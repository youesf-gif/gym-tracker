import { describe, expect, it } from "vitest";
import {
  buildSyncPayloadWithParents,
  filterActiveRecords,
  mergeTableClientPull,
  mergeTableServerPush,
  normalizeOptionalId,
  resolveClientPullRecord,
  resolveServerPushRecord,
  shouldClientWinLWW,
} from "../sync-merge";
import {
  SYNC_TABLE_ORDER,
  emptySyncChangesPayload,
  type ExerciseRecord,
  type SyncChangesPayload,
} from "../sync-types";

const makeExercise = (
  overrides: Partial<ExerciseRecord> = {}
): ExerciseRecord => ({
  id: "ex-1",
  slug: "bench-press",
  name: "Bench Press",
  muscleGroup: "Chest",
  equipment: "Barbell",
  isCustom: false,
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
  deletedAt: null,
  syncStatus: "pending",
  ...overrides,
});

describe("shouldClientWinLWW", () => {
  it("returns true when client updatedAt is newer than server", () => {
    expect(
      shouldClientWinLWW("2026-01-02T12:00:00.000Z", "2026-01-02T11:59:59.000Z")
    ).toBe(true);
  });

  it("returns true on exact timestamp tie", () => {
    expect(
      shouldClientWinLWW("2026-01-02T12:00:00.000Z", "2026-01-02T12:00:00.000Z")
    ).toBe(true);
  });

  it("returns false when server updatedAt is strictly newer", () => {
    expect(
      shouldClientWinLWW("2026-01-02T11:59:59.000Z", "2026-01-02T12:00:00.000Z")
    ).toBe(false);
  });
});

describe("resolveServerPushRecord & mergeTableServerPush", () => {
  it("inserts new client records when absent on server", () => {
    const incoming = makeExercise({ id: "ex-new" });
    const res = resolveServerPushRecord(undefined, incoming);
    expect(res.action).toBe("insert");
    expect(res.winner.id).toBe("ex-new");
  });

  it("rejects stale client record and tracks it in rejectedIds", () => {
    const server = makeExercise({
      id: "ex-1",
      name: "Paused Bench Press",
      updatedAt: "2026-01-05T12:00:00.000Z",
    });
    const staleClient = makeExercise({
      id: "ex-1",
      name: "Bench Press",
      updatedAt: "2026-01-04T12:00:00.000Z",
    });

    const merge = mergeTableServerPush(
      new Map([[server.id, server]]),
      [staleClient]
    );
    expect(merge.toInsert).toHaveLength(0);
    expect(merge.toUpdate).toHaveLength(0);
    expect(merge.acceptedIds).toEqual([]);
    expect(merge.rejectedIds).toEqual(["ex-1"]);
  });

  it("propagates newer client soft-delete onto active server record", () => {
    const server = makeExercise({
      id: "ex-1",
      updatedAt: "2026-01-05T10:00:00.000Z",
      deletedAt: null,
    });
    const clientTombstone = makeExercise({
      id: "ex-1",
      updatedAt: "2026-01-05T11:00:00.000Z",
      deletedAt: "2026-01-05T11:00:00.000Z",
    });

    const merge = mergeTableServerPush(
      new Map([[server.id, server]]),
      [clientTombstone]
    );
    expect(merge.toUpdate).toHaveLength(1);
    expect(merge.toUpdate[0].deletedAt).toBe("2026-01-05T11:00:00.000Z");
    expect(merge.acceptedIds).toEqual(["ex-1"]);
  });

  it("does not allow stale client soft-delete to overwrite newer active server record", () => {
    const server = makeExercise({
      id: "ex-1",
      updatedAt: "2026-01-06T10:00:00.000Z",
      deletedAt: null,
    });
    const staleTombstone = makeExercise({
      id: "ex-1",
      updatedAt: "2026-01-05T10:00:00.000Z",
      deletedAt: "2026-01-05T10:00:00.000Z",
    });

    const res = resolveServerPushRecord(server, staleTombstone);
    expect(res.action).toBe("keep-server");
    expect(res.winner.deletedAt).toBeNull();
  });

  it("resurrects older soft-deleted server record when client has newer active edit", () => {
    const serverTombstone = makeExercise({
      id: "ex-1",
      updatedAt: "2026-01-05T10:00:00.000Z",
      deletedAt: "2026-01-05T10:00:00.000Z",
    });
    const newerClient = makeExercise({
      id: "ex-1",
      name: "Restored Bench",
      updatedAt: "2026-01-06T10:00:00.000Z",
      deletedAt: null,
    });

    const res = resolveServerPushRecord(serverTombstone, newerClient);
    expect(res.action).toBe("update");
    expect(res.winner.deletedAt).toBeNull();
    expect(res.winner.name).toBe("Restored Bench");
  });
});

describe("resolveClientPullRecord & mergeTableClientPull", () => {
  it("inserts unknown server record locally as synced", () => {
    const { syncStatus: _s, ...serverRow } = makeExercise({
      id: "ex-remote",
    });
    void _s;
    const res = resolveClientPullRecord(undefined, serverRow);
    expect(res.shouldWrite).toBe(true);
    expect(res.merged.syncStatus).toBe("synced");
    expect(res.merged.id).toBe("ex-remote");
  });

  it("preserves pending local edit when local updatedAt >= server updatedAt", () => {
    const local = makeExercise({
      id: "ex-1",
      name: "Local Unsynced Name",
      updatedAt: "2026-01-07T12:00:00.000Z",
      syncStatus: "pending",
    });
    const { syncStatus: _s, ...serverRow } = makeExercise({
      id: "ex-1",
      name: "Older Server Name",
      updatedAt: "2026-01-07T11:00:00.000Z",
    });
    void _s;

    const merge = mergeTableClientPull(
      new Map([[local.id, local]]),
      [serverRow]
    );
    expect(merge.appliedCount).toBe(0);
    expect(merge.skippedCount).toBe(1);
    expect(merge.toPut).toHaveLength(0);
  });

  it("overwrites pending local edit when server is strictly newer", () => {
    const local = makeExercise({
      id: "ex-1",
      name: "Local Older Edit",
      updatedAt: "2026-01-07T12:00:00.000Z",
      syncStatus: "pending",
    });
    const { syncStatus: _s, ...serverRow } = makeExercise({
      id: "ex-1",
      name: "Newer Remote Name",
      updatedAt: "2026-01-07T12:05:00.000Z",
    });
    void _s;

    const merge = mergeTableClientPull(
      new Map([[local.id, local]]),
      [serverRow]
    );
    expect(merge.appliedCount).toBe(1);
    expect(merge.toPut[0].name).toBe("Newer Remote Name");
    expect(merge.toPut[0].syncStatus).toBe("synced");
  });

  it("propagates server soft-delete tombstone onto local synced record", () => {
    const local = makeExercise({
      id: "ex-1",
      updatedAt: "2026-01-07T10:00:00.000Z",
      deletedAt: null,
      syncStatus: "synced",
    });
    const { syncStatus: _s, ...serverTombstone } = makeExercise({
      id: "ex-1",
      updatedAt: "2026-01-07T11:00:00.000Z",
      deletedAt: "2026-01-07T11:00:00.000Z",
    });
    void _s;

    const res = resolveClientPullRecord(local, serverTombstone);
    expect(res.shouldWrite).toBe(true);
    expect(res.merged.deletedAt).toBe("2026-01-07T11:00:00.000Z");
    expect(res.merged.syncStatus).toBe("synced");
  });
});

describe("filterActiveRecords & SYNC_TABLE_ORDER", () => {
  it("excludes soft-deleted records", () => {
    const active = makeExercise({ id: "ex-1", deletedAt: null });
    const deleted = makeExercise({
      id: "ex-2",
      deletedAt: "2026-01-05T10:00:00.000Z",
    });
    expect(filterActiveRecords([active, deleted]).map((r) => r.id)).toEqual([
      "ex-1",
    ]);
  });

  it("orders tables in strict foreign-key dependency order", () => {
    expect(SYNC_TABLE_ORDER).toEqual([
      "appSettings",
      "exercises",
      "routines",
      "routineExercises",
      "workoutSessions",
      "workoutExercises",
      "workoutSets",
    ]);
  });
});

describe("normalizeOptionalId & buildSyncPayloadWithParents", () => {
  it("normalizes empty or whitespace-only optional IDs to null", () => {
    expect(normalizeOptionalId(null)).toBeNull();
    expect(normalizeOptionalId(undefined)).toBeNull();
    expect(normalizeOptionalId("")).toBeNull();
    expect(normalizeOptionalId("   ")).toBeNull();
    expect(normalizeOptionalId(" routine-1 ")).toBe("routine-1");
  });

  it("includes all local records on initial sync (lastSyncedAt === null) and normalizes blank routineId", () => {
    const allRecords: SyncChangesPayload = {
      ...emptySyncChangesPayload(),
      exercises: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          slug: "bench-press",
          name: "Bench Press",
          muscleGroup: "Chest",
          equipment: "Barbell",
          isCustom: false,
          createdAt: "2025-01-01T00:00:00.000Z",
          updatedAt: "2025-01-01T00:00:00.000Z",
          deletedAt: null,
        },
      ],
      routines: [
        {
          id: "00000000-0000-4000-8100-000000000001",
          slug: "upper-a",
          name: "Upper A",
          description: "Split",
          sortOrder: 1,
          createdAt: "2025-01-01T00:00:00.000Z",
          updatedAt: "2025-01-01T00:00:00.000Z",
          deletedAt: null,
        },
      ],
      workoutSessions: [
        {
          id: "sess-1",
          name: "Freestyle",
          routineId: "",
          startedAt: "2026-01-01T10:00:00.000Z",
          completedAt: null,
          durationSec: null,
          totalVolumeKg: 0,
          notes: null,
          updatedAt: "2026-01-01T10:00:00.000Z",
          deletedAt: null,
        },
      ],
    };

    const payload = buildSyncPayloadWithParents(
      allRecords,
      emptySyncChangesPayload(),
      null
    );
    expect(payload.exercises).toHaveLength(1);
    expect(payload.routines).toHaveLength(1);
    expect(payload.workoutSessions[0].routineId).toBeNull();
  });

  it("includes referenced parent routines and exercises when pushing a pending session with lastSyncedAt !== null", () => {
    const starterEx = {
      id: "00000000-0000-4000-8000-000000000001",
      slug: "bench-press",
      name: "Bench Press",
      muscleGroup: "Chest",
      equipment: "Barbell",
      isCustom: false,
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
      deletedAt: null,
    };
    const starterRoutine = {
      id: "00000000-0000-4000-8100-000000000001",
      slug: "upper-a",
      name: "Upper A",
      description: "Split",
      sortOrder: 1,
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
      deletedAt: null,
    };
    const session = {
      id: "sess-1",
      name: "Upper A",
      routineId: starterRoutine.id,
      startedAt: "2026-01-02T10:00:00.000Z",
      completedAt: "2026-01-02T10:45:00.000Z",
      durationSec: 2700,
      totalVolumeKg: 1000,
      notes: null,
      updatedAt: "2026-01-02T10:45:00.000Z",
      deletedAt: null,
    };
    const workoutExercise = {
      id: "we-1",
      sessionId: session.id,
      exerciseId: starterEx.id,
      originalExerciseId: "",
      order: 1,
      pinnedNote: null,
      restSeconds: 150,
      updatedAt: "2026-01-02T10:00:00.000Z",
      deletedAt: null,
    };
    const workoutSet = {
      id: "set-1",
      workoutExerciseId: workoutExercise.id,
      setNumber: 1,
      setType: "NORMAL",
      weightKg: 80,
      reps: 8,
      completed: true,
      completedAt: "2026-01-02T10:05:00.000Z",
      estimated1RM: 101.33,
      isWeightPR: false,
      is1RMPR: false,
      isVolumePR: false,
      updatedAt: "2026-01-02T10:05:00.000Z",
      deletedAt: null,
    };

    const allRecords: SyncChangesPayload = {
      ...emptySyncChangesPayload(),
      exercises: [starterEx],
      routines: [starterRoutine],
      workoutSessions: [session],
      workoutExercises: [workoutExercise],
      workoutSets: [workoutSet],
    };

    // Simulate starter routine & exercise already marked synced, while session/we/set are pending
    const pendingOnly: SyncChangesPayload = {
      ...emptySyncChangesPayload(),
      workoutSessions: [session],
      workoutExercises: [workoutExercise],
      workoutSets: [workoutSet],
    };

    const payload = buildSyncPayloadWithParents(
      allRecords,
      pendingOnly,
      "2026-01-01T00:00:00.000Z"
    );

    expect(payload.routines.map((r) => r.id)).toEqual([starterRoutine.id]);
    expect(payload.exercises.map((e) => e.id)).toEqual([starterEx.id]);
    expect(payload.workoutSessions.map((s) => s.id)).toEqual([session.id]);
    expect(payload.workoutExercises[0].originalExerciseId).toBeNull();
    expect(payload.workoutSets.map((s) => s.id)).toEqual([workoutSet.id]);
  });
});
