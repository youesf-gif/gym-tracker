export type SyncStatus = "pending" | "synced";

export interface ServerSyncMeta {
  updatedAt: string;
  deletedAt: string | null;
}

export interface SyncMeta extends ServerSyncMeta {
  syncStatus: SyncStatus;
}

export interface ServerAppSettingsRecord extends ServerSyncMeta {
  id: string;
  unit: "kg" | "lbs";
  defaultRestSec: number;
  defaultBarWeightKg: number;
}

export interface AppSettingsRecord extends ServerAppSettingsRecord, SyncMeta {}

export interface ServerExerciseRecord extends ServerSyncMeta {
  id: string;
  slug: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  isCustom: boolean;
  createdAt: string;
}

export interface ExerciseRecord extends ServerExerciseRecord, SyncMeta {}

export interface ServerRoutineRecord extends ServerSyncMeta {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  sortOrder: number;
  createdAt: string;
}

export interface RoutineRecord extends ServerRoutineRecord, SyncMeta {}

export interface ServerRoutineExerciseRecord extends ServerSyncMeta {
  id: string;
  routineId: string;
  exerciseId: string;
  order: number;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  pinnedNote: string | null;
}

export interface RoutineExerciseRecord
  extends ServerRoutineExerciseRecord,
    SyncMeta {}

export interface ServerWorkoutSessionRecord extends ServerSyncMeta {
  id: string;
  name: string;
  routineId: string | null;
  startedAt: string;
  completedAt: string | null;
  durationSec: number | null;
  totalVolumeKg: number;
  notes: string | null;
}

export interface WorkoutSessionRecord
  extends ServerWorkoutSessionRecord,
    SyncMeta {}

export interface ServerWorkoutExerciseRecord extends ServerSyncMeta {
  id: string;
  sessionId: string;
  exerciseId: string;
  originalExerciseId: string | null;
  order: number;
  pinnedNote: string | null;
  restSeconds: number;
}

export interface WorkoutExerciseRecord
  extends ServerWorkoutExerciseRecord,
    SyncMeta {}

export interface ServerWorkoutSetRecord extends ServerSyncMeta {
  id: string;
  workoutExerciseId: string;
  setNumber: number;
  setType: string;
  weightKg: number;
  reps: number;
  completed: boolean;
  completedAt: string | null;
  estimated1RM: number | null;
  isWeightPR: boolean;
  is1RMPR: boolean;
  isVolumePR: boolean;
}

export interface WorkoutSetRecord extends ServerWorkoutSetRecord, SyncMeta {}

export const SYNC_TABLE_ORDER = [
  "appSettings",
  "exercises",
  "routines",
  "routineExercises",
  "workoutSessions",
  "workoutExercises",
  "workoutSets",
] as const;

export type SyncTableName = (typeof SYNC_TABLE_ORDER)[number];

export interface SyncChangesPayload {
  appSettings: ServerAppSettingsRecord[];
  exercises: ServerExerciseRecord[];
  routines: ServerRoutineRecord[];
  routineExercises: ServerRoutineExerciseRecord[];
  workoutSessions: ServerWorkoutSessionRecord[];
  workoutExercises: ServerWorkoutExerciseRecord[];
  workoutSets: ServerWorkoutSetRecord[];
}

export interface SyncRequestPayload {
  lastSyncedAt: string | null;
  changes: Partial<SyncChangesPayload>;
}

export interface SyncResponsePayload {
  serverTime: string;
  changes: SyncChangesPayload;
}

export function emptySyncChangesPayload(): SyncChangesPayload {
  return {
    appSettings: [],
    exercises: [],
    routines: [],
    routineExercises: [],
    workoutSessions: [],
    workoutExercises: [],
    workoutSets: [],
  };
}
