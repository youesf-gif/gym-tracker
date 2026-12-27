import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DEFAULT_EXERCISES, STARTER_SEED_EPOCH } from "@/lib/default-seed";
import { mergeTableServerPush, normalizeOptionalId } from "@/lib/sync-merge";
import {
  emptySyncChangesPayload,
  type ServerAppSettingsRecord,
  type ServerExerciseRecord,
  type ServerRoutineExerciseRecord,
  type ServerRoutineRecord,
  type ServerWorkoutExerciseRecord,
  type ServerWorkoutSessionRecord,
  type ServerWorkoutSetRecord,
  type SyncChangesPayload,
} from "@/lib/sync-types";

const isoDateString = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)), { message: "Invalid ISO date" });

const AppSettingsSchema = z.object({
  id: z.string().min(1),
  unit: z.enum(["kg", "lbs"]),
  defaultRestSec: z.number().int().min(15).max(600),
  defaultBarWeightKg: z.number().min(0).max(100),
  updatedAt: isoDateString,
  deletedAt: isoDateString.nullable(),
});

const ExerciseSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  muscleGroup: z.string().min(1),
  equipment: z.string().min(1),
  isCustom: z.boolean(),
  createdAt: isoDateString,
  updatedAt: isoDateString,
  deletedAt: isoDateString.nullable(),
});

const RoutineSchema = z.object({
  id: z.string().min(1),
  slug: z.string().nullable(),
  name: z.string().min(1),
  description: z.string().nullable(),
  sortOrder: z.number().int(),
  createdAt: isoDateString,
  updatedAt: isoDateString,
  deletedAt: isoDateString.nullable(),
});

const RoutineExerciseSchema = z.object({
  id: z.string().min(1),
  routineId: z.string().min(1),
  exerciseId: z.string().min(1),
  order: z.number().int(),
  targetSets: z.number().int(),
  targetReps: z.string(),
  restSeconds: z.number().int(),
  pinnedNote: z.string().nullable(),
  updatedAt: isoDateString,
  deletedAt: isoDateString.nullable(),
});

const optionalId = z
  .string()
  .nullable()
  .optional()
  .transform((v) => normalizeOptionalId(v));

const WorkoutSessionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  routineId: optionalId,
  startedAt: isoDateString,
  completedAt: isoDateString.nullable(),
  durationSec: z.number().int().nullable(),
  totalVolumeKg: z.number(),
  notes: z.string().nullable(),
  updatedAt: isoDateString,
  deletedAt: isoDateString.nullable(),
});

const WorkoutExerciseSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  exerciseId: z.string().min(1),
  originalExerciseId: optionalId,
  order: z.number().int(),
  pinnedNote: z.string().nullable(),
  restSeconds: z.number().int(),
  updatedAt: isoDateString,
  deletedAt: isoDateString.nullable(),
});

const WorkoutSetSchema = z.object({
  id: z.string().min(1),
  workoutExerciseId: z.string().min(1),
  setNumber: z.number().int(),
  setType: z.string(),
  weightKg: z.number(),
  reps: z.number().int(),
  completed: z.boolean(),
  completedAt: isoDateString.nullable(),
  estimated1RM: z.number().nullable(),
  isWeightPR: z.boolean(),
  is1RMPR: z.boolean(),
  isVolumePR: z.boolean(),
  updatedAt: isoDateString,
  deletedAt: isoDateString.nullable(),
});

const SyncRequestSchema = z.object({
  lastSyncedAt: isoDateString.nullable().optional().default(null),
  changes: z
    .object({
      appSettings: z.array(AppSettingsSchema).optional().default([]),
      exercises: z.array(ExerciseSchema).optional().default([]),
      routines: z.array(RoutineSchema).optional().default([]),
      routineExercises: z.array(RoutineExerciseSchema).optional().default([]),
      workoutSessions: z.array(WorkoutSessionSchema).optional().default([]),
      workoutExercises: z.array(WorkoutExerciseSchema).optional().default([]),
      workoutSets: z.array(WorkoutSetSchema).optional().default([]),
    })
    .optional()
    .default({}),
});

function verifySyncKey(providedKey: string | null): boolean {
  const expectedKey = process.env.SYNC_SECRET_KEY;
  if (!expectedKey || !providedKey) {
    return false;
  }
  const expectedHash = createHash("sha256").update(expectedKey).digest();
  const providedHash = createHash("sha256").update(providedKey).digest();
  return timingSafeEqual(expectedHash, providedHash);
}

function toAppSettingsServer(row: {
  id: string;
  unit: string;
  defaultRestSec: number;
  defaultBarWeightKg: number;
  updatedAt: Date;
  deletedAt: Date | null;
}): ServerAppSettingsRecord {
  return {
    id: row.id,
    unit: row.unit === "lbs" ? "lbs" : "kg",
    defaultRestSec: row.defaultRestSec,
    defaultBarWeightKg: row.defaultBarWeightKg,
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}

function toExerciseServer(row: {
  id: string;
  slug: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  isCustom: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}): ServerExerciseRecord {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    muscleGroup: row.muscleGroup,
    equipment: row.equipment,
    isCustom: row.isCustom,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}

function toRoutineServer(row: {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}): ServerRoutineRecord {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}

function toRoutineExerciseServer(row: {
  id: string;
  routineId: string;
  exerciseId: string;
  order: number;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  pinnedNote: string | null;
  updatedAt: Date;
  deletedAt: Date | null;
}): ServerRoutineExerciseRecord {
  return {
    id: row.id,
    routineId: row.routineId,
    exerciseId: row.exerciseId,
    order: row.order,
    targetSets: row.targetSets,
    targetReps: row.targetReps,
    restSeconds: row.restSeconds,
    pinnedNote: row.pinnedNote,
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}

function toWorkoutSessionServer(row: {
  id: string;
  name: string;
  routineId: string | null;
  startedAt: Date;
  completedAt: Date | null;
  durationSec: number | null;
  totalVolumeKg: number;
  notes: string | null;
  updatedAt: Date;
  deletedAt: Date | null;
}): ServerWorkoutSessionRecord {
  return {
    id: row.id,
    name: row.name,
    routineId: row.routineId,
    startedAt: row.startedAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    durationSec: row.durationSec,
    totalVolumeKg: row.totalVolumeKg,
    notes: row.notes,
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}

function toWorkoutExerciseServer(row: {
  id: string;
  sessionId: string;
  exerciseId: string;
  originalExerciseId: string | null;
  order: number;
  pinnedNote: string | null;
  restSeconds: number;
  updatedAt: Date;
  deletedAt: Date | null;
}): ServerWorkoutExerciseRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    exerciseId: row.exerciseId,
    originalExerciseId: row.originalExerciseId,
    order: row.order,
    pinnedNote: row.pinnedNote,
    restSeconds: row.restSeconds,
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}

function toWorkoutSetServer(row: {
  id: string;
  workoutExerciseId: string;
  setNumber: number;
  setType: string;
  weightKg: number;
  reps: number;
  completed: boolean;
  completedAt: Date | null;
  estimated1RM: number | null;
  isWeightPR: boolean;
  is1RMPR: boolean;
  isVolumePR: boolean;
  updatedAt: Date;
  deletedAt: Date | null;
}): ServerWorkoutSetRecord {
  return {
    id: row.id,
    workoutExerciseId: row.workoutExerciseId,
    setNumber: row.setNumber,
    setType: row.setType,
    weightKg: row.weightKg,
    reps: row.reps,
    completed: row.completed,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    estimated1RM: row.estimated1RM,
    isWeightPR: row.isWeightPR,
    is1RMPR: row.is1RMPR,
    isVolumePR: row.isVolumePR,
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}

export async function POST(request: Request) {
  if (!verifySyncKey(request.headers.get("x-sync-key"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = SyncRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid sync payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { lastSyncedAt, changes } = parsed.data;
  const since = lastSyncedAt ? new Date(lastSyncedAt) : null;

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const serverTime = new Date();

        // 1. AppSettings
        const incomingAppSettings = changes.appSettings ?? [];
        const existingAppSettings =
          incomingAppSettings.length > 0
            ? await tx.appSettings.findMany({
                where: { id: { in: incomingAppSettings.map((r) => r.id) } },
              })
            : [];
        const appSettingsMerge = mergeTableServerPush(
          new Map(existingAppSettings.map((r) => [r.id, toAppSettingsServer(r)])),
          incomingAppSettings
        );
        for (const row of appSettingsMerge.toInsert) {
          await tx.appSettings.create({
            data: {
              id: row.id,
              unit: row.unit,
              defaultRestSec: row.defaultRestSec,
              defaultBarWeightKg: row.defaultBarWeightKg,
              updatedAt: new Date(row.updatedAt),
              deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
              syncedAt: serverTime,
            },
          });
        }
        for (const row of appSettingsMerge.toUpdate) {
          await tx.appSettings.update({
            where: { id: row.id },
            data: {
              unit: row.unit,
              defaultRestSec: row.defaultRestSec,
              defaultBarWeightKg: row.defaultBarWeightKg,
              updatedAt: new Date(row.updatedAt),
              deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
              syncedAt: serverTime,
            },
          });
        }

        // 2. Exercises
        const incomingExercises = changes.exercises ?? [];
        const existingExercises =
          incomingExercises.length > 0
            ? await tx.exercise.findMany({
                where: { id: { in: incomingExercises.map((r) => r.id) } },
              })
            : [];
        const exercisesMerge = mergeTableServerPush(
          new Map(existingExercises.map((r) => [r.id, toExerciseServer(r)])),
          incomingExercises
        );
        for (const row of [...exercisesMerge.toInsert, ...exercisesMerge.toUpdate]) {
          const conflict = await tx.exercise.findFirst({
            where: { slug: row.slug, id: { not: row.id } },
            select: { id: true },
          });
          const safeSlug = conflict ? `${row.slug}-${row.id.slice(0, 6)}` : row.slug;
          await tx.exercise.upsert({
            where: { id: row.id },
            create: {
              id: row.id,
              slug: safeSlug,
              name: row.name,
              muscleGroup: row.muscleGroup,
              equipment: row.equipment,
              isCustom: row.isCustom,
              createdAt: new Date(row.createdAt),
              updatedAt: new Date(row.updatedAt),
              deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
              syncedAt: serverTime,
            },
            update: {
              slug: safeSlug,
              name: row.name,
              muscleGroup: row.muscleGroup,
              equipment: row.equipment,
              isCustom: row.isCustom,
              updatedAt: new Date(row.updatedAt),
              deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
              syncedAt: serverTime,
            },
          });
        }

        // 3. Routines
        const incomingRoutines = changes.routines ?? [];
        const existingRoutines =
          incomingRoutines.length > 0
            ? await tx.routine.findMany({
                where: { id: { in: incomingRoutines.map((r) => r.id) } },
              })
            : [];
        const routinesMerge = mergeTableServerPush(
          new Map(existingRoutines.map((r) => [r.id, toRoutineServer(r)])),
          incomingRoutines
        );
        for (const row of [...routinesMerge.toInsert, ...routinesMerge.toUpdate]) {
          let safeSlug = row.slug;
          if (safeSlug) {
            const conflict = await tx.routine.findFirst({
              where: { slug: safeSlug, id: { not: row.id } },
              select: { id: true },
            });
            if (conflict) {
              safeSlug = `${safeSlug}-${row.id.slice(0, 6)}`;
            }
          }
          await tx.routine.upsert({
            where: { id: row.id },
            create: {
              id: row.id,
              slug: safeSlug,
              name: row.name,
              description: row.description,
              sortOrder: row.sortOrder,
              createdAt: new Date(row.createdAt),
              updatedAt: new Date(row.updatedAt),
              deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
              syncedAt: serverTime,
            },
            update: {
              slug: safeSlug,
              name: row.name,
              description: row.description,
              sortOrder: row.sortOrder,
              updatedAt: new Date(row.updatedAt),
              deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
              syncedAt: serverTime,
            },
          });
        }

        // 4. RoutineExercises
        const incomingRoutineExercises = changes.routineExercises ?? [];
        const existingRoutineExercises =
          incomingRoutineExercises.length > 0
            ? await tx.routineExercise.findMany({
                where: {
                  id: { in: incomingRoutineExercises.map((r) => r.id) },
                },
              })
            : [];
        const routineExercisesMerge = mergeTableServerPush(
          new Map(
            existingRoutineExercises.map((r) => [
              r.id,
              toRoutineExerciseServer(r),
            ])
          ),
          incomingRoutineExercises
        );
        const reRowsToWrite = [
          ...routineExercisesMerge.toInsert,
          ...routineExercisesMerge.toUpdate,
        ];
        if (reRowsToWrite.length > 0) {
          const refRoutineIds = Array.from(
            new Set(reRowsToWrite.map((r) => r.routineId))
          );
          const refExerciseIds = Array.from(
            new Set(reRowsToWrite.map((r) => r.exerciseId))
          );
          const [validRoutines, validExercises] = await Promise.all([
            tx.routine.findMany({
              where: { id: { in: refRoutineIds } },
              select: { id: true },
            }),
            tx.exercise.findMany({
              where: { id: { in: refExerciseIds } },
              select: { id: true },
            }),
          ]);
          const validRoutineSet = new Set(validRoutines.map((r) => r.id));
          const validExerciseSet = new Set(validExercises.map((e) => e.id));

          for (const row of reRowsToWrite) {
            if (
              !validRoutineSet.has(row.routineId) ||
              !validExerciseSet.has(row.exerciseId)
            ) {
              const idx = routineExercisesMerge.acceptedIds.indexOf(row.id);
              if (idx !== -1) routineExercisesMerge.acceptedIds.splice(idx, 1);
              continue;
            }
            await tx.routineExercise.upsert({
              where: { id: row.id },
              create: {
                id: row.id,
                routineId: row.routineId,
                exerciseId: row.exerciseId,
                order: row.order,
                targetSets: row.targetSets,
                targetReps: row.targetReps,
                restSeconds: row.restSeconds,
                pinnedNote: row.pinnedNote,
                updatedAt: new Date(row.updatedAt),
                deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
                syncedAt: serverTime,
              },
              update: {
                routineId: row.routineId,
                exerciseId: row.exerciseId,
                order: row.order,
                targetSets: row.targetSets,
                targetReps: row.targetReps,
                restSeconds: row.restSeconds,
                pinnedNote: row.pinnedNote,
                updatedAt: new Date(row.updatedAt),
                deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
                syncedAt: serverTime,
              },
            });
          }
        }

        // 5. WorkoutSessions
        const incomingSessions = changes.workoutSessions ?? [];
        const existingSessions =
          incomingSessions.length > 0
            ? await tx.workoutSession.findMany({
                where: { id: { in: incomingSessions.map((r) => r.id) } },
              })
            : [];
        const sessionsMerge = mergeTableServerPush(
          new Map(
            existingSessions.map((r) => [r.id, toWorkoutSessionServer(r)])
          ),
          incomingSessions
        );
        const sessionRowsToWrite = [
          ...sessionsMerge.toInsert,
          ...sessionsMerge.toUpdate,
        ];
        if (sessionRowsToWrite.length > 0) {
          const refRoutineIds = Array.from(
            new Set(
              sessionRowsToWrite
                .map((r) => r.routineId)
                .filter((id): id is string => Boolean(id))
            )
          );
          const validRoutines =
            refRoutineIds.length > 0
              ? await tx.routine.findMany({
                  where: { id: { in: refRoutineIds } },
                  select: { id: true },
                })
              : [];
          const validRoutineSet = new Set(validRoutines.map((r) => r.id));

          for (const row of sessionRowsToWrite) {
            const safeRoutineId =
              row.routineId && validRoutineSet.has(row.routineId)
                ? row.routineId
                : null;
            if (row.routineId !== safeRoutineId) {
              const idx = sessionsMerge.acceptedIds.indexOf(row.id);
              if (idx !== -1) sessionsMerge.acceptedIds.splice(idx, 1);
              sessionsMerge.rejectedIds.push(row.id);
            }
            await tx.workoutSession.upsert({
              where: { id: row.id },
              create: {
                id: row.id,
                name: row.name,
                routineId: safeRoutineId,
                startedAt: new Date(row.startedAt),
                completedAt: row.completedAt ? new Date(row.completedAt) : null,
                durationSec: row.durationSec,
                totalVolumeKg: row.totalVolumeKg,
                notes: row.notes,
                updatedAt: new Date(row.updatedAt),
                deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
                syncedAt: serverTime,
              },
              update: {
                name: row.name,
                routineId: safeRoutineId,
                startedAt: new Date(row.startedAt),
                completedAt: row.completedAt ? new Date(row.completedAt) : null,
                durationSec: row.durationSec,
                totalVolumeKg: row.totalVolumeKg,
                notes: row.notes,
                updatedAt: new Date(row.updatedAt),
                deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
                syncedAt: serverTime,
              },
            });
          }
        }

        // 6. WorkoutExercises
        const incomingWorkoutExercises = changes.workoutExercises ?? [];
        const existingWorkoutExercises =
          incomingWorkoutExercises.length > 0
            ? await tx.workoutExercise.findMany({
                where: {
                  id: { in: incomingWorkoutExercises.map((r) => r.id) },
                },
              })
            : [];
        const workoutExercisesMerge = mergeTableServerPush(
          new Map(
            existingWorkoutExercises.map((r) => [
              r.id,
              toWorkoutExerciseServer(r),
            ])
          ),
          incomingWorkoutExercises
        );
        const weRowsToWrite = [
          ...workoutExercisesMerge.toInsert,
          ...workoutExercisesMerge.toUpdate,
        ];
        if (weRowsToWrite.length > 0) {
          const refSessionIds = Array.from(
            new Set(weRowsToWrite.map((r) => r.sessionId))
          );
          const refExerciseIds = Array.from(
            new Set(
              weRowsToWrite.flatMap((r) =>
                r.originalExerciseId
                  ? [r.exerciseId, r.originalExerciseId]
                  : [r.exerciseId]
              )
            )
          );
          const [validSessions, validExercises] = await Promise.all([
            tx.workoutSession.findMany({
              where: { id: { in: refSessionIds } },
              select: { id: true },
            }),
            tx.exercise.findMany({
              where: { id: { in: refExerciseIds } },
              select: { id: true },
            }),
          ]);
          const validSessionSet = new Set(validSessions.map((s) => s.id));
          const validExerciseSet = new Set(validExercises.map((e) => e.id));

          // Auto-create missing canonical default exercises if referenced
          const defaultById = new Map(DEFAULT_EXERCISES.map((e) => [e.id, e]));
          for (const exId of refExerciseIds) {
            if (validExerciseSet.has(exId)) continue;
            const defEx = defaultById.get(exId);
            if (!defEx) continue;
            const slugConflict = await tx.exercise.findFirst({
              where: { slug: defEx.slug, id: { not: defEx.id } },
              select: { id: true },
            });
            const safeSlug = slugConflict
              ? `${defEx.slug}-${defEx.id.slice(0, 6)}`
              : defEx.slug;
            await tx.exercise.upsert({
              where: { id: defEx.id },
              create: {
                id: defEx.id,
                slug: safeSlug,
                name: defEx.name,
                muscleGroup: defEx.muscleGroup,
                equipment: defEx.equipment,
                isCustom: false,
                createdAt: new Date(STARTER_SEED_EPOCH),
                updatedAt: new Date(STARTER_SEED_EPOCH),
                deletedAt: null,
                syncedAt: serverTime,
              },
              update: {},
            });
            validExerciseSet.add(defEx.id);
          }

          for (const row of weRowsToWrite) {
            if (
              !validSessionSet.has(row.sessionId) ||
              !validExerciseSet.has(row.exerciseId)
            ) {
              const idx = workoutExercisesMerge.acceptedIds.indexOf(row.id);
              if (idx !== -1) workoutExercisesMerge.acceptedIds.splice(idx, 1);
              continue;
            }
            const safeOriginalExerciseId =
              row.originalExerciseId &&
              validExerciseSet.has(row.originalExerciseId)
                ? row.originalExerciseId
                : null;
            if (row.originalExerciseId !== safeOriginalExerciseId) {
              const idx = workoutExercisesMerge.acceptedIds.indexOf(row.id);
              if (idx !== -1) workoutExercisesMerge.acceptedIds.splice(idx, 1);
              workoutExercisesMerge.rejectedIds.push(row.id);
            }
            await tx.workoutExercise.upsert({
              where: { id: row.id },
              create: {
                id: row.id,
                sessionId: row.sessionId,
                exerciseId: row.exerciseId,
                originalExerciseId: safeOriginalExerciseId,
                order: row.order,
                pinnedNote: row.pinnedNote,
                restSeconds: row.restSeconds,
                updatedAt: new Date(row.updatedAt),
                deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
                syncedAt: serverTime,
              },
              update: {
                sessionId: row.sessionId,
                exerciseId: row.exerciseId,
                originalExerciseId: safeOriginalExerciseId,
                order: row.order,
                pinnedNote: row.pinnedNote,
                restSeconds: row.restSeconds,
                updatedAt: new Date(row.updatedAt),
                deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
                syncedAt: serverTime,
              },
            });
          }
        }

        // 7. WorkoutSets
        const incomingSets = changes.workoutSets ?? [];
        const existingSets =
          incomingSets.length > 0
            ? await tx.workoutSet.findMany({
                where: { id: { in: incomingSets.map((r) => r.id) } },
              })
            : [];
        const setsMerge = mergeTableServerPush(
          new Map(existingSets.map((r) => [r.id, toWorkoutSetServer(r)])),
          incomingSets
        );
        const setRowsToWrite = [...setsMerge.toInsert, ...setsMerge.toUpdate];
        if (setRowsToWrite.length > 0) {
          const refWeIds = Array.from(
            new Set(setRowsToWrite.map((r) => r.workoutExerciseId))
          );
          const validWes = await tx.workoutExercise.findMany({
            where: { id: { in: refWeIds } },
            select: { id: true },
          });
          const validWeSet = new Set(validWes.map((we) => we.id));

          for (const row of setRowsToWrite) {
            if (!validWeSet.has(row.workoutExerciseId)) {
              const idx = setsMerge.acceptedIds.indexOf(row.id);
              if (idx !== -1) setsMerge.acceptedIds.splice(idx, 1);
              continue;
            }
            await tx.workoutSet.upsert({
              where: { id: row.id },
              create: {
                id: row.id,
                workoutExerciseId: row.workoutExerciseId,
                setNumber: row.setNumber,
                setType: row.setType,
                weightKg: row.weightKg,
                reps: row.reps,
                completed: row.completed,
                completedAt: row.completedAt ? new Date(row.completedAt) : null,
                estimated1RM: row.estimated1RM,
                isWeightPR: row.isWeightPR,
                is1RMPR: row.is1RMPR,
                isVolumePR: row.isVolumePR,
                updatedAt: new Date(row.updatedAt),
                deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
                syncedAt: serverTime,
              },
              update: {
                workoutExerciseId: row.workoutExerciseId,
                setNumber: row.setNumber,
                setType: row.setType,
                weightKg: row.weightKg,
                reps: row.reps,
                completed: row.completed,
                completedAt: row.completedAt ? new Date(row.completedAt) : null,
                estimated1RM: row.estimated1RM,
                isWeightPR: row.isWeightPR,
                is1RMPR: row.is1RMPR,
                isVolumePR: row.isVolumePR,
                updatedAt: new Date(row.updatedAt),
                deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
                syncedAt: serverTime,
              },
            });
          }
        }

        // Pull server changes updated/synced after `since` (or all if initial sync)
        const buildPullWhere = (
          acceptedIds: string[],
          rejectedIds: string[]
        ) => {
          const acceptedSet = new Set(acceptedIds);
          const where = since
            ? {
                OR: [
                  { syncedAt: { gt: since } },
                  { updatedAt: { gt: since } },
                  ...(rejectedIds.length > 0
                    ? [{ id: { in: rejectedIds } }]
                    : []),
                ],
              }
            : {};
          return { where, acceptedSet };
        };

        const pullChanges: SyncChangesPayload = emptySyncChangesPayload();

        const appSettingsPull = buildPullWhere(
          appSettingsMerge.acceptedIds,
          appSettingsMerge.rejectedIds
        );
        pullChanges.appSettings = (
          await tx.appSettings.findMany({ where: appSettingsPull.where })
        )
          .filter((r) => !appSettingsPull.acceptedSet.has(r.id))
          .map(toAppSettingsServer);

        const exercisesPull = buildPullWhere(
          exercisesMerge.acceptedIds,
          exercisesMerge.rejectedIds
        );
        pullChanges.exercises = (
          await tx.exercise.findMany({ where: exercisesPull.where })
        )
          .filter((r) => !exercisesPull.acceptedSet.has(r.id))
          .map(toExerciseServer);

        const routinesPull = buildPullWhere(
          routinesMerge.acceptedIds,
          routinesMerge.rejectedIds
        );
        pullChanges.routines = (
          await tx.routine.findMany({ where: routinesPull.where })
        )
          .filter((r) => !routinesPull.acceptedSet.has(r.id))
          .map(toRoutineServer);

        const routineExercisesPull = buildPullWhere(
          routineExercisesMerge.acceptedIds,
          routineExercisesMerge.rejectedIds
        );
        pullChanges.routineExercises = (
          await tx.routineExercise.findMany({
            where: routineExercisesPull.where,
          })
        )
          .filter((r) => !routineExercisesPull.acceptedSet.has(r.id))
          .map(toRoutineExerciseServer);

        const sessionsPull = buildPullWhere(
          sessionsMerge.acceptedIds,
          sessionsMerge.rejectedIds
        );
        pullChanges.workoutSessions = (
          await tx.workoutSession.findMany({ where: sessionsPull.where })
        )
          .filter((r) => !sessionsPull.acceptedSet.has(r.id))
          .map(toWorkoutSessionServer);

        const workoutExercisesPull = buildPullWhere(
          workoutExercisesMerge.acceptedIds,
          workoutExercisesMerge.rejectedIds
        );
        pullChanges.workoutExercises = (
          await tx.workoutExercise.findMany({
            where: workoutExercisesPull.where,
          })
        )
          .filter((r) => !workoutExercisesPull.acceptedSet.has(r.id))
          .map(toWorkoutExerciseServer);

        const setsPull = buildPullWhere(
          setsMerge.acceptedIds,
          setsMerge.rejectedIds
        );
        pullChanges.workoutSets = (
          await tx.workoutSet.findMany({ where: setsPull.where })
        )
          .filter((r) => !setsPull.acceptedSet.has(r.id))
          .map(toWorkoutSetServer);

        return {
          serverTime: serverTime.toISOString(),
          changes: pullChanges,
        };
      },
      { timeout: 30000 }
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/sync error:", error);
    return NextResponse.json(
      { error: "Cloud sync failed" },
      { status: 500 }
    );
  }
}
