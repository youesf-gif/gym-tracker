import { z } from "zod";
import { db, generateId, nowIso } from "./db";
import {
  MUSCLE_GROUPS,
  calculateEpley1RM,
  calculateSessionVolumeKg,
  detectPersonalRecords,
  type SetPerformance,
  type SetType,
} from "./fitness";
import {
  buildSyncPayloadWithParents,
  filterActiveRecords,
  normalizeOptionalId,
} from "./sync-merge";
import {
  SYNC_TABLE_ORDER,
  emptySyncChangesPayload,
  type AppSettingsRecord,
  type ExerciseRecord,
  type RoutineExerciseRecord,
  type RoutineRecord,
  type SyncChangesPayload,
  type SyncTableName,
  type WorkoutExerciseRecord,
  type WorkoutSessionRecord,
  type WorkoutSetRecord,
} from "./sync-types";
import type { WorkoutSummaryData } from "@/components/WorkoutSummaryModal";

// ---------------------------------------------------------------------------
// Shared View Types
// ---------------------------------------------------------------------------

export interface ExerciseWithStats {
  id: string;
  slug: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  isCustom: boolean;
  bestWeightKg: number;
  best1RM: number;
  lastLoggedAt: string | null;
  totalWorkingSets: number;
}

export interface RoutineWithDetails {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  sortOrder: number;
  exercises: Array<{
    id: string;
    exerciseId: string;
    order: number;
    targetSets: number;
    targetReps: string;
    restSeconds: number;
    pinnedNote: string | null;
    exercise: {
      id: string;
      name: string;
      muscleGroup: string;
      equipment: string;
    };
  }>;
  lastSession: {
    id: string;
    completedAt: string;
    totalVolumeKg: number;
  } | null;
}

export interface ActiveSessionSummary {
  id: string;
  name: string;
  startedAt: string;
  exercises: Array<{ id: string }>;
}

export interface SessionDetailExercise {
  id: string;
  exerciseId: string;
  originalExerciseId: string | null;
  order: number;
  pinnedNote: string | null;
  restSeconds: number;
  exercise: {
    id: string;
    name: string;
    muscleGroup: string;
    equipment: string;
  };
  originalExercise: {
    id: string;
    name: string;
    muscleGroup: string;
    equipment: string;
  } | null;
  sets: Array<{
    id: string;
    setNumber: number;
    setType: SetType;
    weightKg: number;
    reps: number;
    completed: boolean;
    estimated1RM: number | null;
    isWeightPR: boolean;
    is1RMPR: boolean;
    isVolumePR: boolean;
  }>;
}

export interface SessionDetailPayload {
  session: {
    id: string;
    name: string;
    routineId: string | null;
    startedAt: string;
    completedAt: string | null;
    durationSec: number | null;
    totalVolumeKg: number;
    notes: string | null;
    exercises: SessionDetailExercise[];
  };
  previousByExerciseId: Record<
    string,
    Array<{ setNumber: number; weightKg: number; reps: number; setType: string }>
  >;
  historyByExerciseId: Record<string, SetPerformance[]>;
  previousRoutineVolumeKg: number | null;
}

export interface HistorySessionItem {
  id: string;
  name: string;
  startedAt: string;
  completedAt: string;
  durationSec: number | null;
  totalVolumeKg: number;
  prCount: number;
  workingSetCount: number;
  volumeDeltaKg: number | null;
  exercises: Array<{
    id: string;
    exercise: { id: string; name: string; muscleGroup: string };
    originalExercise: { id: string; name: string } | null;
    sets: Array<{
      id: string;
      setNumber: number;
      setType: string;
      weightKg: number;
      reps: number;
      completed: boolean;
      estimated1RM: number | null;
      isWeightPR: boolean;
      is1RMPR: boolean;
      isVolumePR: boolean;
    }>;
  }>;
}

export interface AnalyticsDataPayload {
  exercisesWithData: Array<{
    id: string;
    name: string;
    muscleGroup: string;
    sessionCount: number;
  }>;
  activeExerciseId: string | null;
  progression: Array<{
    sessionId: string;
    date: string;
    label: string;
    best1RM: number;
    maxWeightKg: number;
    volumeKg: number;
  }>;
  weeklyMuscleSets: Array<{
    muscleGroup: string;
    fullMuscleGroup: string;
    sets: number;
  }>;
  recentPRs: Array<{
    id: string;
    exerciseId: string;
    exerciseName: string;
    muscleGroup: string;
    weightKg: number;
    reps: number;
    estimated1RM: number | null;
    reasons: string[];
    date: string;
  }>;
  totalCompletedSessions: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function stripSyncStatus<T extends { syncStatus: string }>(
  row: T
): Omit<T, "syncStatus"> {
  const { syncStatus: _ignored, ...rest } = row;
  void _ignored;
  return rest;
}

async function loadActiveGraph() {
  const [
    rawExercises,
    rawRoutines,
    rawRoutineExercises,
    rawSessions,
    rawWorkoutExercises,
    rawSets,
  ] = await Promise.all([
    db.exercises.toArray(),
    db.routines.toArray(),
    db.routineExercises.toArray(),
    db.workoutSessions.toArray(),
    db.workoutExercises.toArray(),
    db.workoutSets.toArray(),
  ]);

  const exercises = filterActiveRecords(rawExercises);
  const routines = filterActiveRecords(rawRoutines);
  const routineExercises = filterActiveRecords(rawRoutineExercises);
  const sessions = filterActiveRecords(rawSessions);
  const workoutExercises = filterActiveRecords(rawWorkoutExercises);
  const sets = filterActiveRecords(rawSets);

  return {
    exercises,
    routines,
    routineExercises,
    sessions,
    workoutExercises,
    sets,
  };
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function getAppSettings(): Promise<AppSettingsRecord> {
  const row = await db.appSettings.get("default");
  if (row && row.deletedAt === null) {
    return row;
  }
  return {
    id: "default",
    unit: "kg",
    defaultRestSec: 90,
    defaultBarWeightKg: 20,
    updatedAt: nowIso(),
    deletedAt: null,
    syncStatus: "pending",
  };
}

export async function updateAppSettings(
  patch: Partial<
    Pick<AppSettingsRecord, "unit" | "defaultRestSec" | "defaultBarWeightKg">
  >
): Promise<AppSettingsRecord> {
  const current = await getAppSettings();
  const next: AppSettingsRecord = {
    ...current,
    ...patch,
    id: "default",
    updatedAt: nowIso(),
    deletedAt: null,
    syncStatus: "pending",
  };
  await db.appSettings.put(next);
  return next;
}

// ---------------------------------------------------------------------------
// Exercises
// ---------------------------------------------------------------------------

export async function listExercisesWithStats(): Promise<ExerciseWithStats[]> {
  const { exercises, sessions, workoutExercises, sets } =
    await loadActiveGraph();

  const completedSessionById = new Map<string, WorkoutSessionRecord>();
  for (const s of sessions) {
    if (s.completedAt !== null) {
      completedSessionById.set(s.id, s);
    }
  }

  const setsByWeId = new Map<string, WorkoutSetRecord[]>();
  for (const st of sets) {
    if (!st.completed || st.setType === "WARMUP") continue;
    const list = setsByWeId.get(st.workoutExerciseId) ?? [];
    list.push(st);
    setsByWeId.set(st.workoutExerciseId, list);
  }

  const statsByExerciseId = new Map<
    string,
    {
      bestWeightKg: number;
      best1RM: number;
      lastLoggedAt: string | null;
      totalWorkingSets: number;
    }
  >();

  for (const we of workoutExercises) {
    const sess = completedSessionById.get(we.sessionId);
    if (!sess || !sess.completedAt) continue;

    const current = statsByExerciseId.get(we.exerciseId) ?? {
      bestWeightKg: 0,
      best1RM: 0,
      lastLoggedAt: null,
      totalWorkingSets: 0,
    };

    if (
      !current.lastLoggedAt ||
      Date.parse(sess.completedAt) > Date.parse(current.lastLoggedAt)
    ) {
      current.lastLoggedAt = sess.completedAt;
    }

    const workingSets = setsByWeId.get(we.id) ?? [];
    for (const s of workingSets) {
      current.totalWorkingSets += 1;
      if (s.weightKg > current.bestWeightKg) {
        current.bestWeightKg = s.weightKg;
      }
      const e1rm = s.estimated1RM ?? calculateEpley1RM(s.weightKg, s.reps);
      if (e1rm > current.best1RM) {
        current.best1RM = e1rm;
      }
    }

    statsByExerciseId.set(we.exerciseId, current);
  }

  return exercises
    .sort(
      (a, b) =>
        a.muscleGroup.localeCompare(b.muscleGroup) ||
        a.name.localeCompare(b.name)
    )
    .map((ex) => {
      const stats = statsByExerciseId.get(ex.id);
      return {
        id: ex.id,
        slug: ex.slug,
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        equipment: ex.equipment,
        isCustom: ex.isCustom,
        bestWeightKg: stats?.bestWeightKg ?? 0,
        best1RM: stats?.best1RM ?? 0,
        lastLoggedAt: stats?.lastLoggedAt ?? null,
        totalWorkingSets: stats?.totalWorkingSets ?? 0,
      };
    });
}

export async function createCustomExercise(input: {
  name: string;
  muscleGroup: string;
  equipment: string;
}): Promise<ExerciseRecord> {
  const trimmedName = input.name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 80) {
    throw new Error("Exercise name must be between 2 and 80 characters.");
  }

  const id = generateId();
  const baseSlug = slugify(trimmedName) || "custom-exercise";
  const slug = `${baseSlug}-${id.slice(0, 6)}`;
  const now = nowIso();

  const created: ExerciseRecord = {
    id,
    slug,
    name: trimmedName,
    muscleGroup: input.muscleGroup,
    equipment: input.equipment.trim(),
    isCustom: true,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: "pending",
  };

  await db.exercises.add(created);
  return created;
}

// ---------------------------------------------------------------------------
// Routines
// ---------------------------------------------------------------------------

export async function listRoutinesWithDetails(): Promise<RoutineWithDetails[]> {
  const { exercises, routines, routineExercises, sessions } =
    await loadActiveGraph();

  const exerciseById = new Map(exercises.map((e) => [e.id, e]));

  const reByRoutine = new Map<string, RoutineExerciseRecord[]>();
  for (const re of routineExercises) {
    const list = reByRoutine.get(re.routineId) ?? [];
    list.push(re);
    reByRoutine.set(re.routineId, list);
  }

  const lastSessionByRoutine = new Map<
    string,
    { id: string; completedAt: string; totalVolumeKg: number }
  >();
  const completedSessions = sessions
    .filter((s) => s.completedAt !== null && s.routineId !== null)
    .sort(
      (a, b) => Date.parse(b.completedAt!) - Date.parse(a.completedAt!)
    );

  for (const s of completedSessions) {
    if (s.routineId && !lastSessionByRoutine.has(s.routineId)) {
      lastSessionByRoutine.set(s.routineId, {
        id: s.id,
        completedAt: s.completedAt!,
        totalVolumeKg: s.totalVolumeKg,
      });
    }
  }

  return routines
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder ||
        Date.parse(a.createdAt) - Date.parse(b.createdAt)
    )
    .map((r) => {
      const items = (reByRoutine.get(r.id) ?? [])
        .sort((a, b) => a.order - b.order)
        .map((re) => {
          const ex = exerciseById.get(re.exerciseId);
          if (!ex) return null;
          return {
            id: re.id,
            exerciseId: re.exerciseId,
            order: re.order,
            targetSets: re.targetSets,
            targetReps: re.targetReps,
            restSeconds: re.restSeconds,
            pinnedNote: re.pinnedNote,
            exercise: {
              id: ex.id,
              name: ex.name,
              muscleGroup: ex.muscleGroup,
              equipment: ex.equipment,
            },
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      return {
        id: r.id,
        slug: r.slug,
        name: r.name,
        description: r.description,
        sortOrder: r.sortOrder,
        exercises: items,
        lastSession: lastSessionByRoutine.get(r.id) ?? null,
      };
    });
}

export interface RoutineExercisePayload {
  exerciseId: string;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  pinnedNote: string | null;
}

export async function createRoutine(input: {
  name: string;
  description: string | null;
  exercises: RoutineExercisePayload[];
}): Promise<string> {
  const now = nowIso();
  const routineId = generateId();

  await db.transaction(
    "rw",
    [db.routines, db.routineExercises],
    async () => {
      const existingRoutines = filterActiveRecords(
        await db.routines.toArray()
      );
      const maxSort = existingRoutines.reduce(
        (acc, r) => Math.max(acc, r.sortOrder),
        0
      );

      const routine: RoutineRecord = {
        id: routineId,
        slug: null,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        sortOrder: maxSort + 1,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: "pending",
      };

      const rows: RoutineExerciseRecord[] = input.exercises.map((ex, idx) => ({
        id: generateId(),
        routineId,
        exerciseId: ex.exerciseId,
        order: idx + 1,
        targetSets: Math.max(1, Math.min(12, ex.targetSets)),
        targetReps: ex.targetReps.trim() || "8-10",
        restSeconds: Math.max(15, Math.min(600, ex.restSeconds)),
        pinnedNote: ex.pinnedNote?.trim() ? ex.pinnedNote.trim() : null,
        updatedAt: now,
        deletedAt: null,
        syncStatus: "pending",
      }));

      await db.routines.add(routine);
      await db.routineExercises.bulkAdd(rows);
    }
  );

  return routineId;
}

export async function updateRoutine(
  routineId: string,
  input: {
    name?: string;
    description?: string | null;
    exercises?: RoutineExercisePayload[];
  }
): Promise<void> {
  const now = nowIso();

  await db.transaction(
    "rw",
    [db.routines, db.routineExercises],
    async () => {
      const existing = await db.routines.get(routineId);
      if (!existing || existing.deletedAt !== null) {
        throw new Error("Routine not found");
      }

      if (input.exercises) {
        const existingRows = await db.routineExercises
          .where("routineId")
          .equals(routineId)
          .toArray();

        const softDeleted = existingRows
          .filter((r) => r.deletedAt === null)
          .map((r) => ({
            ...r,
            deletedAt: now,
            updatedAt: now,
            syncStatus: "pending" as const,
          }));

        if (softDeleted.length > 0) {
          await db.routineExercises.bulkPut(softDeleted);
        }

        const nextRows: RoutineExerciseRecord[] = input.exercises.map(
          (ex, idx) => ({
            id: generateId(),
            routineId,
            exerciseId: ex.exerciseId,
            order: idx + 1,
            targetSets: Math.max(1, Math.min(12, ex.targetSets)),
            targetReps: ex.targetReps.trim() || "8-10",
            restSeconds: Math.max(15, Math.min(600, ex.restSeconds)),
            pinnedNote: ex.pinnedNote?.trim() ? ex.pinnedNote.trim() : null,
            updatedAt: now,
            deletedAt: null,
            syncStatus: "pending",
          })
        );

        await db.routineExercises.bulkAdd(nextRows);
      }

      await db.routines.put({
        ...existing,
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description?.trim() || null }
          : {}),
        updatedAt: now,
        syncStatus: "pending",
      });
    }
  );
}

export async function deleteRoutine(routineId: string): Promise<void> {
  const now = nowIso();

  await db.transaction(
    "rw",
    [db.routines, db.routineExercises],
    async () => {
      const existing = await db.routines.get(routineId);
      if (existing && existing.deletedAt === null) {
        await db.routines.put({
          ...existing,
          deletedAt: now,
          updatedAt: now,
          syncStatus: "pending",
        });
      }

      const rows = await db.routineExercises
        .where("routineId")
        .equals(routineId)
        .toArray();
      const activeRows = rows.filter((r) => r.deletedAt === null);
      if (activeRows.length > 0) {
        await db.routineExercises.bulkPut(
          activeRows.map((r) => ({
            ...r,
            deletedAt: now,
            updatedAt: now,
            syncStatus: "pending" as const,
          }))
        );
      }
    }
  );
}

// ---------------------------------------------------------------------------
// Sessions & Active Workout
// ---------------------------------------------------------------------------

export async function getActiveSessionSummary(): Promise<ActiveSessionSummary | null> {
  const [rawSessions, rawWes] = await Promise.all([
    db.workoutSessions.toArray(),
    db.workoutExercises.toArray(),
  ]);

  const activeSessions = filterActiveRecords(rawSessions)
    .filter((s) => s.completedAt === null)
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));

  const latest = activeSessions[0];
  if (!latest) return null;

  const activeWes = filterActiveRecords(rawWes)
    .filter((we) => we.sessionId === latest.id)
    .sort((a, b) => a.order - b.order);

  return {
    id: latest.id,
    name: latest.name,
    startedAt: latest.startedAt,
    exercises: activeWes.map((we) => ({ id: we.id })),
  };
}

export async function listCompletedSessionsWithDetails(): Promise<
  HistorySessionItem[]
> {
  const { exercises, sessions, workoutExercises, sets } =
    await loadActiveGraph();

  const exerciseById = new Map(exercises.map((e) => [e.id, e]));
  const completedDesc = sessions
    .filter((s) => s.completedAt !== null)
    .sort(
      (a, b) => Date.parse(b.completedAt!) - Date.parse(a.completedAt!)
    );

  // Volume delta vs chronologically previous completed session of the same routine
  const byRoutineAsc = new Map<string, WorkoutSessionRecord[]>();
  for (const s of [...completedDesc].reverse()) {
    if (!s.routineId) continue;
    const list = byRoutineAsc.get(s.routineId) ?? [];
    list.push(s);
    byRoutineAsc.set(s.routineId, list);
  }

  const prevVolumeMap = new Map<string, number | null>();
  for (const list of byRoutineAsc.values()) {
    for (let i = 0; i < list.length; i++) {
      prevVolumeMap.set(list[i].id, i > 0 ? list[i - 1].totalVolumeKg : null);
    }
  }

  const weBySession = new Map<string, WorkoutExerciseRecord[]>();
  for (const we of workoutExercises) {
    const list = weBySession.get(we.sessionId) ?? [];
    list.push(we);
    weBySession.set(we.sessionId, list);
  }

  const setsByWe = new Map<string, WorkoutSetRecord[]>();
  for (const s of sets) {
    const list = setsByWe.get(s.workoutExerciseId) ?? [];
    list.push(s);
    setsByWe.set(s.workoutExerciseId, list);
  }

  return completedDesc.map((s) => {
    const wes = (weBySession.get(s.id) ?? []).sort((a, b) => a.order - b.order);

    let prCount = 0;
    let workingSetCount = 0;

    const exItems = wes
      .map((we) => {
        const ex = exerciseById.get(we.exerciseId);
        if (!ex) return null;
        const origEx = we.originalExerciseId
          ? exerciseById.get(we.originalExerciseId) ?? null
          : null;
        const weSets = (setsByWe.get(we.id) ?? []).sort(
          (a, b) => a.setNumber - b.setNumber
        );

        for (const st of weSets) {
          if (st.completed && st.setType !== "WARMUP") {
            workingSetCount += 1;
            if (st.isWeightPR || st.is1RMPR || st.isVolumePR) {
              prCount += 1;
            }
          }
        }

        return {
          id: we.id,
          exercise: {
            id: ex.id,
            name: ex.name,
            muscleGroup: ex.muscleGroup,
          },
          originalExercise: origEx
            ? { id: origEx.id, name: origEx.name }
            : null,
          sets: weSets.map((st) => ({
            id: st.id,
            setNumber: st.setNumber,
            setType: st.setType,
            weightKg: st.weightKg,
            reps: st.reps,
            completed: st.completed,
            estimated1RM: st.estimated1RM,
            isWeightPR: st.isWeightPR,
            is1RMPR: st.is1RMPR,
            isVolumePR: st.isVolumePR,
          })),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const prevVol = prevVolumeMap.get(s.id) ?? null;
    const volumeDeltaKg =
      prevVol !== null
        ? Math.round((s.totalVolumeKg - prevVol) * 100) / 100
        : null;

    return {
      id: s.id,
      name: s.name,
      startedAt: s.startedAt,
      completedAt: s.completedAt!,
      durationSec: s.durationSec,
      totalVolumeKg: s.totalVolumeKg,
      prCount,
      workingSetCount,
      volumeDeltaKg,
      exercises: exItems,
    };
  });
}

export async function startWorkoutSession(input: {
  routineId?: string | null;
  name?: string;
}): Promise<string> {
  const sessionId = generateId();
  const now = nowIso();
  const routineId = normalizeOptionalId(input.routineId);

  if (!routineId) {
    const created: WorkoutSessionRecord = {
      id: sessionId,
      name: input.name?.trim() || "Freestyle Session",
      routineId: null,
      startedAt: now,
      completedAt: null,
      durationSec: null,
      totalVolumeKg: 0,
      notes: null,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    };
    await db.workoutSessions.add(created);
    return sessionId;
  }

  await db.transaction(
    "rw",
    [
      db.routines,
      db.routineExercises,
      db.workoutSessions,
      db.workoutExercises,
      db.workoutSets,
    ],
    async () => {
      const routine = await db.routines.get(routineId);
      if (!routine || routine.deletedAt !== null) {
        throw new Error("Routine not found");
      }

      const routineExercises = filterActiveRecords(
        await db.routineExercises
          .where("routineId")
          .equals(routine.id)
          .toArray()
      ).sort((a, b) => a.order - b.order);

      const allSessions = filterActiveRecords(
        await db.workoutSessions.toArray()
      );
      const completedSessionById = new Map(
        allSessions
          .filter((s) => s.completedAt !== null)
          .map((s) => [s.id, s])
      );

      const allWes = filterActiveRecords(await db.workoutExercises.toArray());
      const allSets = filterActiveRecords(await db.workoutSets.toArray());
      const setsByWe = new Map<string, WorkoutSetRecord[]>();
      for (const st of allSets) {
        const list = setsByWe.get(st.workoutExerciseId) ?? [];
        list.push(st);
        setsByWe.set(st.workoutExerciseId, list);
      }

      // Sort workoutExercises by parent session completedAt desc
      const completedWes = allWes
        .filter((we) => completedSessionById.has(we.sessionId))
        .sort((a, b) => {
          const sa = completedSessionById.get(a.sessionId)!;
          const sb = completedSessionById.get(b.sessionId)!;
          return Date.parse(sb.completedAt!) - Date.parse(sa.completedAt!);
        });

      const latestByExercise = new Map<
        string,
        Array<{ weightKg: number; reps: number }>
      >();
      for (const we of completedWes) {
        if (latestByExercise.has(we.exerciseId)) continue;
        const working = (setsByWe.get(we.id) ?? [])
          .sort((a, b) => a.setNumber - b.setNumber)
          .filter((s) => s.completed && s.setType !== "WARMUP");
        if (working.length > 0) {
          latestByExercise.set(
            we.exerciseId,
            working.map((s) => ({ weightKg: s.weightKg, reps: s.reps }))
          );
        }
      }

      const sessionRow: WorkoutSessionRecord = {
        id: sessionId,
        name: input.name?.trim() || routine.name,
        routineId: routine.id,
        startedAt: now,
        completedAt: null,
        durationSec: null,
        totalVolumeKg: 0,
        notes: null,
        updatedAt: now,
        deletedAt: null,
        syncStatus: "pending",
      };

      const weRows: WorkoutExerciseRecord[] = [];
      const setRows: WorkoutSetRecord[] = [];

      routineExercises.forEach((re, idx) => {
        const weId = generateId();
        weRows.push({
          id: weId,
          sessionId,
          exerciseId: re.exerciseId,
          originalExerciseId: null,
          order: idx + 1,
          pinnedNote: re.pinnedNote,
          restSeconds: re.restSeconds,
          updatedAt: now,
          deletedAt: null,
          syncStatus: "pending",
        });

        const prevSets = latestByExercise.get(re.exerciseId) ?? [];
        const setCount = Math.max(re.targetSets, 1);

        for (let sIdx = 0; sIdx < setCount; sIdx++) {
          const fallbackPrev = prevSets[sIdx] ?? prevSets[prevSets.length - 1];
          setRows.push({
            id: generateId(),
            workoutExerciseId: weId,
            setNumber: sIdx + 1,
            setType: "NORMAL",
            weightKg: fallbackPrev ? fallbackPrev.weightKg : 0,
            reps: fallbackPrev ? fallbackPrev.reps : 0,
            completed: false,
            completedAt: null,
            estimated1RM: null,
            isWeightPR: false,
            is1RMPR: false,
            isVolumePR: false,
            updatedAt: now,
            deletedAt: null,
            syncStatus: "pending",
          });
        }
      });

      await db.workoutSessions.add(sessionRow);
      if (weRows.length > 0) await db.workoutExercises.bulkAdd(weRows);
      if (setRows.length > 0) await db.workoutSets.bulkAdd(setRows);
    }
  );

  return sessionId;
}

function buildExerciseContextMapsFromGraph(
  sessionId: string,
  exerciseIds: string[],
  sessions: WorkoutSessionRecord[],
  workoutExercises: WorkoutExerciseRecord[],
  sets: WorkoutSetRecord[]
) {
  const previousByExerciseId: Record<
    string,
    Array<{ setNumber: number; weightKg: number; reps: number; setType: string }>
  > = {};
  const historyByExerciseId: Record<string, SetPerformance[]> = {};

  if (exerciseIds.length === 0) {
    return { previousByExerciseId, historyByExerciseId };
  }

  const targetExerciseSet = new Set(exerciseIds);
  const completedSessionById = new Map(
    sessions
      .filter((s) => s.id !== sessionId && s.completedAt !== null)
      .map((s) => [s.id, s])
  );

  const setsByWe = new Map<string, WorkoutSetRecord[]>();
  for (const st of sets) {
    const list = setsByWe.get(st.workoutExerciseId) ?? [];
    list.push(st);
    setsByWe.set(st.workoutExerciseId, list);
  }

  const pastWes = workoutExercises
    .filter(
      (we) =>
        targetExerciseSet.has(we.exerciseId) &&
        we.sessionId !== sessionId &&
        completedSessionById.has(we.sessionId)
    )
    .sort((a, b) => {
      const sa = completedSessionById.get(a.sessionId)!;
      const sb = completedSessionById.get(b.sessionId)!;
      return Date.parse(sb.completedAt!) - Date.parse(sa.completedAt!);
    });

  for (const we of pastWes) {
    const workingSets = (setsByWe.get(we.id) ?? [])
      .sort((a, b) => a.setNumber - b.setNumber)
      .filter(
        (s) =>
          s.completed &&
          s.setType !== "WARMUP" &&
          s.weightKg > 0 &&
          s.reps > 0
      );

    if (!previousByExerciseId[we.exerciseId] && workingSets.length > 0) {
      previousByExerciseId[we.exerciseId] = workingSets.map((s, idx) => ({
        setNumber: idx + 1,
        weightKg: s.weightKg,
        reps: s.reps,
        setType: s.setType,
      }));
    }

    if (!historyByExerciseId[we.exerciseId]) {
      historyByExerciseId[we.exerciseId] = [];
    }
    for (const s of workingSets) {
      historyByExerciseId[we.exerciseId].push({
        weightKg: s.weightKg,
        reps: s.reps,
        setType: s.setType as SetType,
        completed: true,
      });
    }
  }

  return { previousByExerciseId, historyByExerciseId };
}

export async function getSessionDetail(
  sessionId: string
): Promise<SessionDetailPayload | null> {
  const { exercises, sessions, workoutExercises, sets } =
    await loadActiveGraph();

  const session = sessions.find((s) => s.id === sessionId);
  if (!session) return null;

  const exerciseById = new Map(exercises.map((e) => [e.id, e]));
  const setsByWe = new Map<string, WorkoutSetRecord[]>();
  for (const st of sets) {
    const list = setsByWe.get(st.workoutExerciseId) ?? [];
    list.push(st);
    setsByWe.set(st.workoutExerciseId, list);
  }

  const sessionWes = workoutExercises
    .filter((we) => we.sessionId === session.id)
    .sort((a, b) => a.order - b.order);

  const mappedExercises: SessionDetailExercise[] = sessionWes
    .map((we) => {
      const ex = exerciseById.get(we.exerciseId);
      if (!ex) return null;
      const origEx = we.originalExerciseId
        ? exerciseById.get(we.originalExerciseId) ?? null
        : null;
      const weSets = (setsByWe.get(we.id) ?? []).sort(
        (a, b) => a.setNumber - b.setNumber
      );

      return {
        id: we.id,
        exerciseId: we.exerciseId,
        originalExerciseId: we.originalExerciseId,
        order: we.order,
        pinnedNote: we.pinnedNote,
        restSeconds: we.restSeconds,
        exercise: {
          id: ex.id,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          equipment: ex.equipment,
        },
        originalExercise: origEx
          ? {
              id: origEx.id,
              name: origEx.name,
              muscleGroup: origEx.muscleGroup,
              equipment: origEx.equipment,
            }
          : null,
        sets: weSets.map((s) => ({
          id: s.id,
          setNumber: s.setNumber,
          setType: s.setType as SetType,
          weightKg: s.weightKg,
          reps: s.reps,
          completed: s.completed,
          estimated1RM: s.estimated1RM,
          isWeightPR: s.isWeightPR,
          is1RMPR: s.is1RMPR,
          isVolumePR: s.isVolumePR,
        })),
      };
    })
    .filter((x): x is SessionDetailExercise => x !== null);

  const exerciseIds = Array.from(
    new Set(mappedExercises.map((e) => e.exerciseId))
  );
  const { previousByExerciseId, historyByExerciseId } =
    buildExerciseContextMapsFromGraph(
      session.id,
      exerciseIds,
      sessions,
      workoutExercises,
      sets
    );

  let previousRoutineVolumeKg: number | null = null;
  if (session.routineId) {
    const prevRoutine = sessions
      .filter(
        (s) =>
          s.routineId === session.routineId &&
          s.id !== session.id &&
          s.completedAt !== null
      )
      .sort(
        (a, b) => Date.parse(b.completedAt!) - Date.parse(a.completedAt!)
      )[0];
    previousRoutineVolumeKg = prevRoutine?.totalVolumeKg ?? null;
  }

  return {
    session: {
      id: session.id,
      name: session.name,
      routineId: session.routineId,
      startedAt: session.startedAt,
      completedAt: session.completedAt,
      durationSec: session.durationSec,
      totalVolumeKg: session.totalVolumeKg,
      notes: session.notes,
      exercises: mappedExercises,
    },
    previousByExerciseId,
    historyByExerciseId,
    previousRoutineVolumeKg,
  };
}

export async function addExerciseToSession(
  sessionId: string,
  input: { exerciseId: string; pinnedNote?: string | null; restSeconds?: number }
): Promise<void> {
  const now = nowIso();
  await db.transaction(
    "rw",
    [db.workoutSessions, db.workoutExercises, db.workoutSets],
    async () => {
      const existingWes = filterActiveRecords(
        await db.workoutExercises.where("sessionId").equals(sessionId).toArray()
      );
      const maxOrder = existingWes.reduce(
        (acc, we) => Math.max(acc, we.order),
        0
      );

      // Look up last completed performance for pre-filling set 1
      const allSessions = filterActiveRecords(
        await db.workoutSessions.toArray()
      );
      const completedSessionById = new Map(
        allSessions
          .filter((s) => s.id !== sessionId && s.completedAt !== null)
          .map((s) => [s.id, s])
      );
      const allWesForEx = filterActiveRecords(
        await db.workoutExercises
          .where("exerciseId")
          .equals(input.exerciseId)
          .toArray()
      )
        .filter((we) => completedSessionById.has(we.sessionId))
        .sort((a, b) => {
          const sa = completedSessionById.get(a.sessionId)!;
          const sb = completedSessionById.get(b.sessionId)!;
          return Date.parse(sb.completedAt!) - Date.parse(sa.completedAt!);
        });

      let prefillWeight = 0;
      let prefillReps = 0;
      if (allWesForEx[0]) {
        const prevSets = filterActiveRecords(
          await db.workoutSets
            .where("workoutExerciseId")
            .equals(allWesForEx[0].id)
            .toArray()
        )
          .filter((s) => s.completed && s.setType !== "WARMUP")
          .sort((a, b) => a.setNumber - b.setNumber);
        if (prevSets[0]) {
          prefillWeight = prevSets[0].weightKg;
          prefillReps = prevSets[0].reps;
        }
      }

      const weId = generateId();
      await db.workoutExercises.add({
        id: weId,
        sessionId,
        exerciseId: input.exerciseId,
        originalExerciseId: null,
        order: maxOrder + 1,
        pinnedNote: input.pinnedNote ?? null,
        restSeconds: input.restSeconds ?? 90,
        updatedAt: now,
        deletedAt: null,
        syncStatus: "pending",
      });

      await db.workoutSets.add({
        id: generateId(),
        workoutExerciseId: weId,
        setNumber: 1,
        setType: "NORMAL",
        weightKg: prefillWeight,
        reps: prefillReps,
        completed: false,
        completedAt: null,
        estimated1RM: null,
        isWeightPR: false,
        is1RMPR: false,
        isVolumePR: false,
        updatedAt: now,
        deletedAt: null,
        syncStatus: "pending",
      });
    }
  );
}

export async function swapWorkoutExercise(
  workoutExerciseId: string,
  newExerciseId: string
): Promise<void> {
  const existing = await db.workoutExercises.get(workoutExerciseId);
  if (!existing || existing.deletedAt !== null) return;
  if (existing.exerciseId === newExerciseId) return;

  let nextOriginal = existing.originalExerciseId;
  if (!existing.originalExerciseId) {
    nextOriginal = existing.exerciseId;
  } else if (newExerciseId === existing.originalExerciseId) {
    nextOriginal = null;
  }

  await db.workoutExercises.put({
    ...existing,
    exerciseId: newExerciseId,
    originalExerciseId: nextOriginal,
    updatedAt: nowIso(),
    syncStatus: "pending",
  });
}

export async function addSetToWorkoutExercise(
  workoutExerciseId: string,
  input: { setType?: SetType; weightKg?: number; reps?: number }
): Promise<WorkoutSetRecord> {
  const now = nowIso();
  const existingSets = filterActiveRecords(
    await db.workoutSets
      .where("workoutExerciseId")
      .equals(workoutExerciseId)
      .toArray()
  ).sort((a, b) => a.setNumber - b.setNumber);

  const lastSet = existingSets[existingSets.length - 1];
  const nextNumber = (lastSet?.setNumber ?? 0) + 1;

  const created: WorkoutSetRecord = {
    id: generateId(),
    workoutExerciseId,
    setNumber: nextNumber,
    setType: input.setType ?? "NORMAL",
    weightKg: input.weightKg ?? 0,
    reps: input.reps ?? 0,
    completed: false,
    completedAt: null,
    estimated1RM: null,
    isWeightPR: false,
    is1RMPR: false,
    isVolumePR: false,
    updatedAt: now,
    deletedAt: null,
    syncStatus: "pending",
  };

  await db.workoutSets.add(created);
  return created;
}

export async function updateWorkoutSet(
  sessionId: string,
  setId: string,
  patch: Partial<{
    setType: SetType;
    weightKg: number;
    reps: number;
    completed: boolean;
  }>
): Promise<WorkoutSetRecord | null> {
  const now = nowIso();

  return db.transaction(
    "rw",
    [db.workoutSessions, db.workoutExercises, db.workoutSets],
    async () => {
      const currentSet = await db.workoutSets.get(setId);
      if (!currentSet || currentSet.deletedAt !== null) return null;

      const currentWe = await db.workoutExercises.get(
        currentSet.workoutExerciseId
      );
      if (!currentWe || currentWe.deletedAt !== null) return null;

      const nextSetType = (patch.setType ?? currentSet.setType) as SetType;
      const nextWeightKg = patch.weightKg ?? currentSet.weightKg;
      const nextReps = patch.reps ?? currentSet.reps;
      const nextCompleted = patch.completed ?? currentSet.completed;

      let estimated1RM: number | null = null;
      let isWeightPR = false;
      let is1RMPR = false;
      let isVolumePR = false;

      if (
        nextCompleted &&
        nextSetType !== "WARMUP" &&
        nextWeightKg > 0 &&
        nextReps > 0
      ) {
        estimated1RM = calculateEpley1RM(nextWeightKg, nextReps);

        const allSessions = filterActiveRecords(
          await db.workoutSessions.toArray()
        );
        const eligibleSessionIds = new Set(
          allSessions
            .filter((s) => s.completedAt !== null || s.id === sessionId)
            .map((s) => s.id)
        );

        const matchingWeIds = new Set(
          filterActiveRecords(
            await db.workoutExercises
              .where("exerciseId")
              .equals(currentWe.exerciseId)
              .toArray()
          )
            .filter((we) => eligibleSessionIds.has(we.sessionId))
            .map((we) => we.id)
        );

        const allSets = filterActiveRecords(await db.workoutSets.toArray());
        const history: SetPerformance[] = allSets
          .filter(
            (s) =>
              s.id !== setId &&
              s.completed &&
              s.setType !== "WARMUP" &&
              matchingWeIds.has(s.workoutExerciseId)
          )
          .map((s) => ({
            weightKg: s.weightKg,
            reps: s.reps,
            setType: s.setType as SetType,
            completed: true,
          }));

        const pr = detectPersonalRecords(
          {
            weightKg: nextWeightKg,
            reps: nextReps,
            setType: nextSetType,
            completed: true,
          },
          history
        );
        isWeightPR = pr.isWeightPR;
        is1RMPR = pr.is1RMPR;
        isVolumePR = pr.isVolumePR;
      }

      const updated: WorkoutSetRecord = {
        ...currentSet,
        setType: nextSetType,
        weightKg: nextWeightKg,
        reps: nextReps,
        completed: nextCompleted,
        completedAt: nextCompleted ? currentSet.completedAt ?? now : null,
        estimated1RM,
        isWeightPR,
        is1RMPR,
        isVolumePR,
        updatedAt: now,
        syncStatus: "pending",
      };

      await db.workoutSets.put(updated);
      return updated;
    }
  );
}

export async function deleteWorkoutSet(setId: string): Promise<void> {
  const now = nowIso();
  await db.transaction("rw", [db.workoutSets], async () => {
    const target = await db.workoutSets.get(setId);
    if (!target || target.deletedAt !== null) return;

    await db.workoutSets.put({
      ...target,
      deletedAt: now,
      updatedAt: now,
      syncStatus: "pending",
    });

    const remaining = filterActiveRecords(
      await db.workoutSets
        .where("workoutExerciseId")
        .equals(target.workoutExerciseId)
        .toArray()
    ).sort((a, b) => a.setNumber - b.setNumber);

    const toRenumber: WorkoutSetRecord[] = [];
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i].setNumber !== i + 1) {
        toRenumber.push({
          ...remaining[i],
          setNumber: i + 1,
          updatedAt: now,
          syncStatus: "pending",
        });
      }
    }
    if (toRenumber.length > 0) {
      await db.workoutSets.bulkPut(toRenumber);
    }
  });
}

export async function completeWorkoutSession(
  sessionId: string,
  input: { durationSec?: number; name?: string; notes?: string | null }
): Promise<{ summary: WorkoutSummaryData }> {
  const now = nowIso();

  return db.transaction(
    "rw",
    [
      db.exercises,
      db.workoutSessions,
      db.workoutExercises,
      db.workoutSets,
    ],
    async () => {
      const [
        rawExercises,
        rawSessions,
        rawWes,
        rawSets,
      ] = await Promise.all([
        db.exercises.toArray(),
        db.workoutSessions.toArray(),
        db.workoutExercises.toArray(),
        db.workoutSets.toArray(),
      ]);

      const exercises = filterActiveRecords(rawExercises);
      const sessions = filterActiveRecords(rawSessions);
      const workoutExercises = filterActiveRecords(rawWes);
      const sets = filterActiveRecords(rawSets);

      const session = sessions.find((s) => s.id === sessionId);
      if (!session) throw new Error("Session not found");

      const exerciseById = new Map(exercises.map((e) => [e.id, e]));
      const sessionWes = workoutExercises
        .filter((we) => we.sessionId === sessionId)
        .sort((a, b) => a.order - b.order);

      const exerciseIds = Array.from(
        new Set(sessionWes.map((we) => we.exerciseId))
      );
      const { historyByExerciseId } = buildExerciseContextMapsFromGraph(
        sessionId,
        exerciseIds,
        sessions,
        workoutExercises,
        sets
      );

      const setsByWe = new Map<string, WorkoutSetRecord[]>();
      for (const st of sets) {
        const list = setsByWe.get(st.workoutExerciseId) ?? [];
        list.push(st);
        setsByWe.set(st.workoutExerciseId, list);
      }

      const computedDuration =
        input.durationSec ??
        Math.max(
          60,
          Math.round(
            (Date.now() - Date.parse(session.startedAt)) / 1000
          )
        );

      const allSetsPerf: SetPerformance[] = [];
      const prs: WorkoutSummaryData["prs"] = [];
      const setsToUpdate: WorkoutSetRecord[] = [];
      let workingSetsCount = 0;

      for (const we of sessionWes) {
        const exName = exerciseById.get(we.exerciseId)?.name ?? "Exercise";
        const runningHistory = [...(historyByExerciseId[we.exerciseId] ?? [])];
        const weSets = (setsByWe.get(we.id) ?? []).sort(
          (a, b) => a.setNumber - b.setNumber
        );

        for (const s of weSets) {
          if (!s.completed || s.weightKg <= 0 || s.reps <= 0) continue;

          const perf: SetPerformance = {
            weightKg: s.weightKg,
            reps: s.reps,
            setType: s.setType as SetType,
            completed: true,
          };
          allSetsPerf.push(perf);

          if (s.setType === "WARMUP") {
            setsToUpdate.push({
              ...s,
              estimated1RM: null,
              isWeightPR: false,
              is1RMPR: false,
              isVolumePR: false,
              updatedAt: now,
              syncStatus: "pending",
            });
            continue;
          }

          workingSetsCount += 1;
          const prResult = detectPersonalRecords(perf, runningHistory);
          const estimated1RM = calculateEpley1RM(s.weightKg, s.reps);

          setsToUpdate.push({
            ...s,
            estimated1RM,
            isWeightPR: prResult.isWeightPR,
            is1RMPR: prResult.is1RMPR,
            isVolumePR: prResult.isVolumePR,
            updatedAt: now,
            syncStatus: "pending",
          });

          if (prResult.isAnyPR) {
            prs.push({
              exerciseName: exName,
              setNumber: s.setNumber,
              weightKg: s.weightKg,
              reps: s.reps,
              estimated1RM,
              reasons: prResult.reasons,
            });
          }

          runningHistory.push(perf);
        }
      }

      if (setsToUpdate.length > 0) {
        await db.workoutSets.bulkPut(setsToUpdate);
      }

      const totalVolumeKg = calculateSessionVolumeKg(allSetsPerf);
      const nextName = input.name?.trim() || session.name;

      await db.workoutSessions.put({
        ...session,
        name: nextName,
        notes: input.notes !== undefined ? input.notes : session.notes,
        completedAt: now,
        durationSec: computedDuration,
        totalVolumeKg,
        updatedAt: now,
        syncStatus: "pending",
      });

      let previousRoutineVolumeKg: number | null = null;
      if (session.routineId) {
        const prevRoutine = sessions
          .filter(
            (s) =>
              s.routineId === session.routineId &&
              s.id !== session.id &&
              s.completedAt !== null
          )
          .sort(
            (a, b) => Date.parse(b.completedAt!) - Date.parse(a.completedAt!)
          )[0];
        previousRoutineVolumeKg = prevRoutine?.totalVolumeKg ?? null;
      }

      const volumeDeltaKg =
        previousRoutineVolumeKg !== null
          ? Math.round((totalVolumeKg - previousRoutineVolumeKg) * 100) / 100
          : null;

      return {
        summary: {
          sessionName: nextName,
          totalVolumeKg,
          previousRoutineVolumeKg,
          volumeDeltaKg,
          durationSec: computedDuration,
          workingSetsCount,
          prs,
        },
      };
    }
  );
}

export async function discardWorkoutSession(sessionId: string): Promise<void> {
  const now = nowIso();
  await db.transaction(
    "rw",
    [db.workoutSessions, db.workoutExercises, db.workoutSets],
    async () => {
      const session = await db.workoutSessions.get(sessionId);
      if (session && session.deletedAt === null) {
        await db.workoutSessions.put({
          ...session,
          deletedAt: now,
          updatedAt: now,
          syncStatus: "pending",
        });
      }

      const wes = filterActiveRecords(
        await db.workoutExercises.where("sessionId").equals(sessionId).toArray()
      );
      if (wes.length > 0) {
        await db.workoutExercises.bulkPut(
          wes.map((we) => ({
            ...we,
            deletedAt: now,
            updatedAt: now,
            syncStatus: "pending" as const,
          }))
        );

        const weIds = wes.map((we) => we.id);
        const sets = filterActiveRecords(
          await db.workoutSets
            .where("workoutExerciseId")
            .anyOf(weIds)
            .toArray()
        );
        if (sets.length > 0) {
          await db.workoutSets.bulkPut(
            sets.map((s) => ({
              ...s,
              deletedAt: now,
              updatedAt: now,
              syncStatus: "pending" as const,
            }))
          );
        }
      }
    }
  );
}

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

export async function getAnalyticsData(
  requestedExerciseId?: string
): Promise<AnalyticsDataPayload> {
  const { exercises, sessions, workoutExercises, sets } =
    await loadActiveGraph();

  const exerciseById = new Map(exercises.map((e) => [e.id, e]));
  const completedSessions = sessions
    .filter((s) => s.completedAt !== null)
    .sort((a, b) => Date.parse(a.completedAt!) - Date.parse(b.completedAt!));

  const weBySession = new Map<string, WorkoutExerciseRecord[]>();
  for (const we of workoutExercises) {
    const list = weBySession.get(we.sessionId) ?? [];
    list.push(we);
    weBySession.set(we.sessionId, list);
  }

  const setsByWe = new Map<string, WorkoutSetRecord[]>();
  for (const st of sets) {
    if (!st.completed) continue;
    const list = setsByWe.get(st.workoutExerciseId) ?? [];
    list.push(st);
    setsByWe.set(st.workoutExerciseId, list);
  }

  const exerciseStatsMap = new Map<
    string,
    { id: string; name: string; muscleGroup: string; sessionCount: number }
  >();

  for (const s of completedSessions) {
    const seenInSession = new Set<string>();
    for (const we of weBySession.get(s.id) ?? []) {
      const ex = exerciseById.get(we.exerciseId);
      if (!ex) continue;
      const weSets = setsByWe.get(we.id) ?? [];
      const hasWorkingSet = weSets.some(
        (set) => set.setType !== "WARMUP" && set.weightKg > 0 && set.reps > 0
      );
      if (!hasWorkingSet) continue;

      const existing = exerciseStatsMap.get(we.exerciseId) ?? {
        id: we.exerciseId,
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        sessionCount: 0,
      };
      if (!seenInSession.has(we.exerciseId)) {
        existing.sessionCount += 1;
        seenInSession.add(we.exerciseId);
      }
      exerciseStatsMap.set(we.exerciseId, existing);
    }
  }

  const exercisesWithData = Array.from(exerciseStatsMap.values()).sort(
    (a, b) => b.sessionCount - a.sessionCount || a.name.localeCompare(b.name)
  );

  const activeExerciseId =
    requestedExerciseId && exerciseStatsMap.has(requestedExerciseId)
      ? requestedExerciseId
      : exercisesWithData[0]?.id ?? null;

  const progression: AnalyticsDataPayload["progression"] = [];
  if (activeExerciseId) {
    for (const s of completedSessions) {
      const matching = (weBySession.get(s.id) ?? []).filter(
        (we) => we.exerciseId === activeExerciseId
      );
      if (matching.length === 0) continue;

      let best1RM = 0;
      let maxWeightKg = 0;
      let volumeKg = 0;

      for (const we of matching) {
        for (const set of setsByWe.get(we.id) ?? []) {
          if (set.setType === "WARMUP" || set.weightKg <= 0 || set.reps <= 0) {
            continue;
          }
          const e1rm =
            set.estimated1RM ?? calculateEpley1RM(set.weightKg, set.reps);
          if (e1rm > best1RM) best1RM = e1rm;
          if (set.weightKg > maxWeightKg) maxWeightKg = set.weightKg;
          volumeKg += set.weightKg * set.reps;
        }
      }

      if (best1RM > 0) {
        const d = new Date(s.completedAt!);
        progression.push({
          sessionId: s.id,
          date: d.toISOString(),
          label: d.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
          best1RM: Math.round(best1RM * 100) / 100,
          maxWeightKg: Math.round(maxWeightKg * 100) / 100,
          volumeKg: Math.round(volumeKg),
        });
      }
    }
  }

  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const muscleCounts = new Map<string, number>();
  for (const mg of MUSCLE_GROUPS) {
    muscleCounts.set(mg, 0);
  }

  for (const s of completedSessions) {
    if (!s.completedAt || Date.parse(s.completedAt) < sevenDaysAgoMs) continue;
    for (const we of weBySession.get(s.id) ?? []) {
      const ex = exerciseById.get(we.exerciseId);
      if (!ex) continue;
      const workingSets = (setsByWe.get(we.id) ?? []).filter(
        (set) => set.setType !== "WARMUP" && set.weightKg > 0 && set.reps > 0
      ).length;
      muscleCounts.set(
        ex.muscleGroup,
        (muscleCounts.get(ex.muscleGroup) ?? 0) + workingSets
      );
    }
  }

  const weeklyMuscleSets = MUSCLE_GROUPS.map((mg) => ({
    muscleGroup: mg === "Hamstrings/Glutes" ? "Hams/Glutes" : mg,
    fullMuscleGroup: mg,
    sets: muscleCounts.get(mg) ?? 0,
  }));

  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const weById = new Map(workoutExercises.map((we) => [we.id, we]));

  const recentPRs = sets
    .filter(
      (set) =>
        set.completed &&
        set.setType !== "WARMUP" &&
        (set.isWeightPR || set.is1RMPR || set.isVolumePR)
    )
    .sort((a, b) => {
      const ta = a.completedAt ? Date.parse(a.completedAt) : 0;
      const tb = b.completedAt ? Date.parse(b.completedAt) : 0;
      return tb - ta;
    })
    .slice(0, 10)
    .map((set) => {
      const we = weById.get(set.workoutExerciseId);
      const ex = we ? exerciseById.get(we.exerciseId) : undefined;
      const sess = we ? sessionById.get(we.sessionId) : undefined;
      const reasons: string[] = [];
      if (set.isWeightPR) reasons.push("Weight");
      if (set.is1RMPR) reasons.push("1RM");
      if (set.isVolumePR) reasons.push("Volume");

      return {
        id: set.id,
        exerciseId: we?.exerciseId ?? "",
        exerciseName: ex?.name ?? "Exercise",
        muscleGroup: ex?.muscleGroup ?? "",
        weightKg: set.weightKg,
        reps: set.reps,
        estimated1RM: set.estimated1RM,
        reasons,
        date: sess?.completedAt ?? set.completedAt ?? "",
      };
    });

  return {
    exercisesWithData,
    activeExerciseId,
    progression,
    weeklyMuscleSets,
    recentPRs,
    totalCompletedSessions: completedSessions.length,
  };
}

// ---------------------------------------------------------------------------
// Sync Helpers & JSON Backup
// ---------------------------------------------------------------------------

export async function countPendingChanges(): Promise<number> {
  const counts = await Promise.all([
    db.appSettings.where("syncStatus").equals("pending").count(),
    db.exercises.where("syncStatus").equals("pending").count(),
    db.routines.where("syncStatus").equals("pending").count(),
    db.routineExercises.where("syncStatus").equals("pending").count(),
    db.workoutSessions.where("syncStatus").equals("pending").count(),
    db.workoutExercises.where("syncStatus").equals("pending").count(),
    db.workoutSets.where("syncStatus").equals("pending").count(),
  ]);
  return counts.reduce((sum, n) => sum + n, 0);
}

export async function collectPendingChanges(
  lastSyncedAt: string | null = null
): Promise<{
  payload: SyncChangesPayload;
  snapshots: Record<SyncTableName, Map<string, string>>;
}> {
  const [
    allAppSettings,
    allExercises,
    allRoutines,
    allRoutineExercises,
    allWorkoutSessions,
    allWorkoutExercises,
    allWorkoutSets,
  ] = await Promise.all([
    db.appSettings.toArray(),
    db.exercises.toArray(),
    db.routines.toArray(),
    db.routineExercises.toArray(),
    db.workoutSessions.toArray(),
    db.workoutExercises.toArray(),
    db.workoutSets.toArray(),
  ]);

  const appSettings = allAppSettings.filter((r) => r.syncStatus === "pending");
  const exercises = allExercises.filter((r) => r.syncStatus === "pending");
  const routines = allRoutines.filter((r) => r.syncStatus === "pending");
  const routineExercises = allRoutineExercises.filter(
    (r) => r.syncStatus === "pending"
  );
  const workoutSessions = allWorkoutSessions.filter(
    (r) => r.syncStatus === "pending"
  );
  const workoutExercises = allWorkoutExercises.filter(
    (r) => r.syncStatus === "pending"
  );
  const workoutSets = allWorkoutSets.filter((r) => r.syncStatus === "pending");

  const snapshots: Record<SyncTableName, Map<string, string>> = {
    appSettings: new Map(appSettings.map((r) => [r.id, r.updatedAt])),
    exercises: new Map(exercises.map((r) => [r.id, r.updatedAt])),
    routines: new Map(routines.map((r) => [r.id, r.updatedAt])),
    routineExercises: new Map(routineExercises.map((r) => [r.id, r.updatedAt])),
    workoutSessions: new Map(workoutSessions.map((r) => [r.id, r.updatedAt])),
    workoutExercises: new Map(workoutExercises.map((r) => [r.id, r.updatedAt])),
    workoutSets: new Map(workoutSets.map((r) => [r.id, r.updatedAt])),
  };

  const allRecords: SyncChangesPayload = {
    appSettings: allAppSettings.map(stripSyncStatus),
    exercises: allExercises.map(stripSyncStatus),
    routines: allRoutines.map(stripSyncStatus),
    routineExercises: allRoutineExercises.map(stripSyncStatus),
    workoutSessions: allWorkoutSessions.map(stripSyncStatus),
    workoutExercises: allWorkoutExercises.map(stripSyncStatus),
    workoutSets: allWorkoutSets.map(stripSyncStatus),
  };

  const pendingRecords: SyncChangesPayload = {
    appSettings: appSettings.map(stripSyncStatus),
    exercises: exercises.map(stripSyncStatus),
    routines: routines.map(stripSyncStatus),
    routineExercises: routineExercises.map(stripSyncStatus),
    workoutSessions: workoutSessions.map(stripSyncStatus),
    workoutExercises: workoutExercises.map(stripSyncStatus),
    workoutSets: workoutSets.map(stripSyncStatus),
  };

  const payload = buildSyncPayloadWithParents(
    allRecords,
    pendingRecords,
    lastSyncedAt
  );

  return { payload, snapshots };
}

export interface DatabaseBackupFile {
  version: 1;
  exportedAt: string;
  tables: SyncChangesPayload;
}

export async function exportDatabaseBackup(): Promise<DatabaseBackupFile> {
  const [
    appSettings,
    exercises,
    routines,
    routineExercises,
    workoutSessions,
    workoutExercises,
    workoutSets,
  ] = await Promise.all([
    db.appSettings.toArray(),
    db.exercises.toArray(),
    db.routines.toArray(),
    db.routineExercises.toArray(),
    db.workoutSessions.toArray(),
    db.workoutExercises.toArray(),
    db.workoutSets.toArray(),
  ]);

  return {
    version: 1,
    exportedAt: nowIso(),
    tables: {
      appSettings: appSettings.map(stripSyncStatus),
      exercises: exercises.map(stripSyncStatus),
      routines: routines.map(stripSyncStatus),
      routineExercises: routineExercises.map(stripSyncStatus),
      workoutSessions: workoutSessions.map(stripSyncStatus),
      workoutExercises: workoutExercises.map(stripSyncStatus),
      workoutSets: workoutSets.map(stripSyncStatus),
    },
  };
}

const BackupSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  tables: z.object({
    appSettings: z.array(
      z.object({
        id: z.string().min(1),
        unit: z.enum(["kg", "lbs"]),
        defaultRestSec: z.number().int(),
        defaultBarWeightKg: z.number(),
        updatedAt: z.string(),
        deletedAt: z.string().nullable(),
      })
    ),
    exercises: z.array(
      z.object({
        id: z.string().min(1),
        slug: z.string().min(1),
        name: z.string().min(1),
        muscleGroup: z.string().min(1),
        equipment: z.string().min(1),
        isCustom: z.boolean(),
        createdAt: z.string(),
        updatedAt: z.string(),
        deletedAt: z.string().nullable(),
      })
    ),
    routines: z.array(
      z.object({
        id: z.string().min(1),
        slug: z.string().nullable(),
        name: z.string().min(1),
        description: z.string().nullable(),
        sortOrder: z.number().int(),
        createdAt: z.string(),
        updatedAt: z.string(),
        deletedAt: z.string().nullable(),
      })
    ),
    routineExercises: z.array(
      z.object({
        id: z.string().min(1),
        routineId: z.string().min(1),
        exerciseId: z.string().min(1),
        order: z.number().int(),
        targetSets: z.number().int(),
        targetReps: z.string(),
        restSeconds: z.number().int(),
        pinnedNote: z.string().nullable(),
        updatedAt: z.string(),
        deletedAt: z.string().nullable(),
      })
    ),
    workoutSessions: z.array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        routineId: z.string().nullable(),
        startedAt: z.string(),
        completedAt: z.string().nullable(),
        durationSec: z.number().int().nullable(),
        totalVolumeKg: z.number(),
        notes: z.string().nullable(),
        updatedAt: z.string(),
        deletedAt: z.string().nullable(),
      })
    ),
    workoutExercises: z.array(
      z.object({
        id: z.string().min(1),
        sessionId: z.string().min(1),
        exerciseId: z.string().min(1),
        originalExerciseId: z.string().nullable(),
        order: z.number().int(),
        pinnedNote: z.string().nullable(),
        restSeconds: z.number().int(),
        updatedAt: z.string(),
        deletedAt: z.string().nullable(),
      })
    ),
    workoutSets: z.array(
      z.object({
        id: z.string().min(1),
        workoutExerciseId: z.string().min(1),
        setNumber: z.number().int(),
        setType: z.string(),
        weightKg: z.number(),
        reps: z.number().int(),
        completed: z.boolean(),
        completedAt: z.string().nullable(),
        estimated1RM: z.number().nullable(),
        isWeightPR: z.boolean(),
        is1RMPR: z.boolean(),
        isVolumePR: z.boolean(),
        updatedAt: z.string(),
        deletedAt: z.string().nullable(),
      })
    ),
  }),
});

export async function importDatabaseBackup(
  rawJson: unknown
): Promise<{ importedRecords: number }> {
  const parsed = BackupSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new Error("Invalid backup file format.");
  }

  const tables = parsed.data.tables;
  let importedRecords = 0;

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
      await Promise.all([
        db.appSettings.clear(),
        db.exercises.clear(),
        db.routines.clear(),
        db.routineExercises.clear(),
        db.workoutSessions.clear(),
        db.workoutExercises.clear(),
        db.workoutSets.clear(),
      ]);

      const withPending = <T extends object>(rows: T[]) =>
        rows.map((r) => ({ ...r, syncStatus: "pending" as const }));

      if (tables.appSettings.length > 0) {
        await db.appSettings.bulkPut(withPending(tables.appSettings));
      }
      if (tables.exercises.length > 0) {
        await db.exercises.bulkPut(withPending(tables.exercises));
      }
      if (tables.routines.length > 0) {
        await db.routines.bulkPut(withPending(tables.routines));
      }
      if (tables.routineExercises.length > 0) {
        await db.routineExercises.bulkPut(withPending(tables.routineExercises));
      }
      if (tables.workoutSessions.length > 0) {
        await db.workoutSessions.bulkPut(withPending(tables.workoutSessions));
      }
      if (tables.workoutExercises.length > 0) {
        await db.workoutExercises.bulkPut(withPending(tables.workoutExercises));
      }
      if (tables.workoutSets.length > 0) {
        await db.workoutSets.bulkPut(withPending(tables.workoutSets));
      }

      for (const t of SYNC_TABLE_ORDER) {
        importedRecords += tables[t].length;
      }
    }
  );

  return { importedRecords };
}

export { emptySyncChangesPayload };
