import { db } from "./db";
import { collectPendingChanges } from "./local-repo";
import { mergeTableClientPull } from "./sync-merge";
import {
  SYNC_TABLE_ORDER,
  type SyncResponsePayload,
  type SyncTableName,
} from "./sync-types";

const KEY_SYNC_PASSCODE = "ironlog_sync_key";
const KEY_LAST_SYNCED_AT = "ironlog_last_synced_at";
const KEY_AUTO_SYNC = "ironlog_auto_sync";

export function getStoredSyncKey(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(KEY_SYNC_PASSCODE) ?? "";
}

export function setStoredSyncKey(value: string): void {
  if (typeof window === "undefined") return;
  const trimmed = value.trim();
  if (trimmed) {
    window.localStorage.setItem(KEY_SYNC_PASSCODE, trimmed);
  } else {
    window.localStorage.removeItem(KEY_SYNC_PASSCODE);
  }
}

export function getStoredLastSyncedAt(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(KEY_LAST_SYNCED_AT);
}

export function setStoredLastSyncedAt(iso: string | null): void {
  if (typeof window === "undefined") return;
  if (iso) {
    window.localStorage.setItem(KEY_LAST_SYNCED_AT, iso);
  } else {
    window.localStorage.removeItem(KEY_LAST_SYNCED_AT);
  }
}

export function getStoredAutoSync(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(KEY_AUTO_SYNC) === "true";
}

export function setStoredAutoSync(enabled: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY_AUTO_SYNC, enabled ? "true" : "false");
}

export type SyncResult =
  | {
      ok: true;
      serverTime: string;
      pushedCount: number;
      pulledCount: number;
    }
  | {
      ok: false;
      error: string;
    };

let inFlightSync: Promise<SyncResult> | null = null;

export function performCloudSync(options?: {
  syncKey?: string;
}): Promise<SyncResult> {
  if (inFlightSync) {
    return inFlightSync;
  }

  inFlightSync = runCloudSyncInternal(options).finally(() => {
    inFlightSync = null;
  });

  return inFlightSync;
}

async function runCloudSyncInternal(options?: {
  syncKey?: string;
}): Promise<SyncResult> {
  if (typeof window === "undefined") {
    return { ok: false, error: "Sync is only available in the browser." };
  }

  if (!navigator.onLine) {
    return { ok: false, error: "Offline — changes saved locally." };
  }

  const syncKey = (options?.syncKey ?? getStoredSyncKey()).trim();
  if (!syncKey) {
    return { ok: false, error: "Configure your Sync Passcode first." };
  }

  try {
    const lastSyncedAt = getStoredLastSyncedAt();
    const { payload, snapshots } = await collectPendingChanges(lastSyncedAt);

    const pushedCount = SYNC_TABLE_ORDER.reduce(
      (sum, table) => sum + payload[table].length,
      0
    );

    const res = await fetch("/api/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Sync-Key": syncKey,
      },
      body: JSON.stringify({
        lastSyncedAt,
        changes: payload,
      }),
    });

    if (res.status === 401) {
      return { ok: false, error: "Invalid Sync Passcode." };
    }
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return {
        ok: false,
        error: errData.error || `Sync failed (${res.status})`,
      };
    }

    const data: SyncResponsePayload = await res.json();
    let pulledCount = 0;

    await db.transaction(
      "rw",
      [
        db.appSettings,
        db.exercises,
        db.routines,
        db.routineExercises,
        db.workoutSessions,
        db.workoutExercises,
        db.workoutSets,
      ],
      async () => {
        const markSyncedIfUnchanged = async <
          T extends { id: string; updatedAt: string; syncStatus: "pending" | "synced" },
        >(
          tableName: SyncTableName,
          table: {
            bulkGet: (ids: string[]) => Promise<(T | undefined)[]>;
            bulkPut: (items: T[]) => Promise<unknown>;
          }
        ) => {
          const snapMap = snapshots[tableName];
          if (snapMap.size === 0) return;
          const ids = Array.from(snapMap.keys());
          const currentRows = await table.bulkGet(ids);
          const toMark: T[] = [];
          for (const row of currentRows) {
            if (!row) continue;
            if (row.updatedAt === snapMap.get(row.id)) {
              toMark.push({ ...row, syncStatus: "synced" });
            }
          }
          if (toMark.length > 0) {
            await table.bulkPut(toMark);
          }
        };

        await markSyncedIfUnchanged("appSettings", db.appSettings);
        await markSyncedIfUnchanged("exercises", db.exercises);
        await markSyncedIfUnchanged("routines", db.routines);
        await markSyncedIfUnchanged("routineExercises", db.routineExercises);
        await markSyncedIfUnchanged("workoutSessions", db.workoutSessions);
        await markSyncedIfUnchanged("workoutExercises", db.workoutExercises);
        await markSyncedIfUnchanged("workoutSets", db.workoutSets);

        const applyPull = async <
          T extends { id: string; updatedAt: string; deletedAt: string | null; syncStatus: "pending" | "synced" },
        >(
          incoming: Omit<T, "syncStatus">[],
          table: {
            bulkGet: (ids: string[]) => Promise<(T | undefined)[]>;
            bulkPut: (items: T[]) => Promise<unknown>;
          }
        ) => {
          if (!incoming || incoming.length === 0) return;
          const existing = await table.bulkGet(incoming.map((r) => r.id));
          const localById = new Map<string, T>();
          for (const row of existing) {
            if (row) localById.set(row.id, row);
          }
          const merged = mergeTableClientPull(localById, incoming);
          if (merged.toPut.length > 0) {
            await table.bulkPut(merged.toPut);
            pulledCount += merged.appliedCount;
          }
        };

        await applyPull(data.changes.appSettings, db.appSettings);
        await applyPull(data.changes.exercises, db.exercises);
        await applyPull(data.changes.routines, db.routines);
        await applyPull(data.changes.routineExercises, db.routineExercises);
        await applyPull(data.changes.workoutSessions, db.workoutSessions);
        await applyPull(data.changes.workoutExercises, db.workoutExercises);
        await applyPull(data.changes.workoutSets, db.workoutSets);
      }
    );

    setStoredLastSyncedAt(data.serverTime);

    return {
      ok: true,
      serverTime: data.serverTime,
      pushedCount,
      pulledCount,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Network error during Cloud Sync.",
    };
  }
}
