import {
  emptySyncChangesPayload,
  type ServerSyncMeta,
  type SyncChangesPayload,
  type SyncMeta,
} from "./sync-types";

export function parseTimestampMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Last-Write-Wins predicate for client -> server push.
 * Client wins on >= (including exact ties).
 */
export function shouldClientWinLWW(
  clientUpdatedAt: string,
  serverUpdatedAt: string
): boolean {
  return parseTimestampMs(clientUpdatedAt) >= parseTimestampMs(serverUpdatedAt);
}

export function resolveServerPushRecord<
  T extends ServerSyncMeta & { id: string },
>(
  existingServer: T | undefined,
  incomingClient: T
): { action: "insert" | "update" | "keep-server"; winner: T } {
  if (!existingServer) {
    return { action: "insert", winner: incomingClient };
  }
  if (shouldClientWinLWW(incomingClient.updatedAt, existingServer.updatedAt)) {
    return { action: "update", winner: incomingClient };
  }
  return { action: "keep-server", winner: existingServer };
}

export function resolveClientPullRecord<T extends SyncMeta & { id: string }>(
  local: T | undefined,
  incomingServer: Omit<T, "syncStatus">
): { shouldWrite: boolean; merged: T } {
  const syncedServer = { ...incomingServer, syncStatus: "synced" } as T;
  if (!local) {
    return { shouldWrite: true, merged: syncedServer };
  }

  const serverMs = parseTimestampMs(incomingServer.updatedAt);
  const localMs = parseTimestampMs(local.updatedAt);

  if (local.syncStatus === "synced") {
    if (serverMs >= localMs) {
      return { shouldWrite: true, merged: syncedServer };
    }
    return { shouldWrite: false, merged: local };
  }

  // Local record has unsynced edits: only overwrite if server is strictly newer.
  if (serverMs > localMs) {
    return { shouldWrite: true, merged: syncedServer };
  }
  return { shouldWrite: false, merged: local };
}

export function mergeTableServerPush<T extends ServerSyncMeta & { id: string }>(
  existingById: ReadonlyMap<string, T>,
  incoming: readonly T[]
): {
  toInsert: T[];
  toUpdate: T[];
  acceptedIds: string[];
  rejectedIds: string[];
} {
  const toInsert: T[] = [];
  const toUpdate: T[] = [];
  const acceptedIds: string[] = [];
  const rejectedIds: string[] = [];

  for (const item of incoming) {
    const existing = existingById.get(item.id);
    const res = resolveServerPushRecord(existing, item);
    if (res.action === "insert") {
      toInsert.push(res.winner);
      acceptedIds.push(item.id);
    } else if (res.action === "update") {
      toUpdate.push(res.winner);
      acceptedIds.push(item.id);
    } else {
      rejectedIds.push(item.id);
    }
  }

  return { toInsert, toUpdate, acceptedIds, rejectedIds };
}

export function mergeTableClientPull<T extends SyncMeta & { id: string }>(
  localById: ReadonlyMap<string, T>,
  incoming: readonly Omit<T, "syncStatus">[]
): {
  toPut: T[];
  appliedCount: number;
  skippedCount: number;
} {
  const toPut: T[] = [];
  let appliedCount = 0;
  let skippedCount = 0;

  for (const item of incoming) {
    const local = localById.get(item.id);
    const res = resolveClientPullRecord(local, item);
    if (res.shouldWrite) {
      toPut.push(res.merged);
      appliedCount += 1;
    } else {
      skippedCount += 1;
    }
  }

  return { toPut, appliedCount, skippedCount };
}

export function filterActiveRecords<T extends { deletedAt: string | null }>(
  records: readonly T[]
): T[] {
  return records.filter((r) => r.deletedAt === null);
}

export function normalizeOptionalId(
  value: string | null | undefined
): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function dedupeById<T extends { id: string }>(items: readonly T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

/**
 * Ensures outgoing sync payloads always include referenced parent records
 * (and all local records on initial sync when lastSyncedAt === null),
 * while normalizing optional FK fields (e.g. "" -> null).
 */
export function buildSyncPayloadWithParents(
  allRecords: SyncChangesPayload,
  pendingRecords: SyncChangesPayload,
  lastSyncedAt: string | null
): SyncChangesPayload {
  const normalizeSession = (
    s: SyncChangesPayload["workoutSessions"][number]
  ) => ({
    ...s,
    routineId: normalizeOptionalId(s.routineId),
  });

  const normalizeWorkoutExercise = (
    we: SyncChangesPayload["workoutExercises"][number]
  ) => ({
    ...we,
    originalExerciseId: normalizeOptionalId(we.originalExerciseId),
  });

  if (lastSyncedAt === null) {
    return {
      appSettings: dedupeById(allRecords.appSettings),
      exercises: dedupeById(allRecords.exercises),
      routines: dedupeById(allRecords.routines),
      routineExercises: dedupeById(allRecords.routineExercises),
      workoutSessions: dedupeById(allRecords.workoutSessions).map(
        normalizeSession
      ),
      workoutExercises: dedupeById(allRecords.workoutExercises).map(
        normalizeWorkoutExercise
      ),
      workoutSets: dedupeById(allRecords.workoutSets),
    };
  }

  const out = emptySyncChangesPayload();

  const allExercisesById = new Map(allRecords.exercises.map((r) => [r.id, r]));
  const allRoutinesById = new Map(allRecords.routines.map((r) => [r.id, r]));
  const allSessionsById = new Map(
    allRecords.workoutSessions.map((r) => [r.id, normalizeSession(r)])
  );
  const allWesById = new Map(
    allRecords.workoutExercises.map((r) => [r.id, normalizeWorkoutExercise(r)])
  );

  const exerciseMap = new Map(pendingRecords.exercises.map((r) => [r.id, r]));
  const routineMap = new Map(pendingRecords.routines.map((r) => [r.id, r]));
  const routineExerciseMap = new Map(
    pendingRecords.routineExercises.map((r) => [r.id, r])
  );
  const sessionMap = new Map(
    pendingRecords.workoutSessions.map((r) => [r.id, normalizeSession(r)])
  );
  const weMap = new Map(
    pendingRecords.workoutExercises.map((r) => [
      r.id,
      normalizeWorkoutExercise(r),
    ])
  );
  const setMap = new Map(pendingRecords.workoutSets.map((r) => [r.id, r]));

  // 1. WorkoutSets -> WorkoutExercises
  for (const s of setMap.values()) {
    if (!weMap.has(s.workoutExerciseId)) {
      const parentWe = allWesById.get(s.workoutExerciseId);
      if (parentWe) weMap.set(parentWe.id, parentWe);
    }
  }

  // 2. WorkoutExercises -> WorkoutSessions & Exercises
  for (const we of weMap.values()) {
    if (!sessionMap.has(we.sessionId)) {
      const parentSession = allSessionsById.get(we.sessionId);
      if (parentSession) sessionMap.set(parentSession.id, parentSession);
    }
    if (!exerciseMap.has(we.exerciseId)) {
      const parentEx = allExercisesById.get(we.exerciseId);
      if (parentEx) exerciseMap.set(parentEx.id, parentEx);
    }
    if (we.originalExerciseId && !exerciseMap.has(we.originalExerciseId)) {
      const origEx = allExercisesById.get(we.originalExerciseId);
      if (origEx) exerciseMap.set(origEx.id, origEx);
    }
  }

  // 3. WorkoutSessions -> Routines
  for (const sess of sessionMap.values()) {
    if (sess.routineId && !routineMap.has(sess.routineId)) {
      const parentRoutine = allRoutinesById.get(sess.routineId);
      if (parentRoutine) routineMap.set(parentRoutine.id, parentRoutine);
    }
  }

  // 4. RoutineExercises -> Routines & Exercises
  for (const re of routineExerciseMap.values()) {
    if (!routineMap.has(re.routineId)) {
      const parentRoutine = allRoutinesById.get(re.routineId);
      if (parentRoutine) routineMap.set(parentRoutine.id, parentRoutine);
    }
    if (!exerciseMap.has(re.exerciseId)) {
      const parentEx = allExercisesById.get(re.exerciseId);
      if (parentEx) exerciseMap.set(parentEx.id, parentEx);
    }
  }

  out.appSettings = dedupeById(pendingRecords.appSettings);
  out.exercises = Array.from(exerciseMap.values());
  out.routines = Array.from(routineMap.values());
  out.routineExercises = Array.from(routineExerciseMap.values());
  out.workoutSessions = Array.from(sessionMap.values());
  out.workoutExercises = Array.from(weMap.values());
  out.workoutSets = Array.from(setMap.values());

  return out;
}
