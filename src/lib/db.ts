import Dexie, { type Table } from "dexie";
import type {
  AppSettingsRecord,
  ExerciseRecord,
  RoutineExerciseRecord,
  RoutineRecord,
  WorkoutExerciseRecord,
  WorkoutSessionRecord,
  WorkoutSetRecord,
} from "./sync-types";

export class IronlogDatabase extends Dexie {
  appSettings!: Table<AppSettingsRecord, string>;
  exercises!: Table<ExerciseRecord, string>;
  routines!: Table<RoutineRecord, string>;
  routineExercises!: Table<RoutineExerciseRecord, string>;
  workoutSessions!: Table<WorkoutSessionRecord, string>;
  workoutExercises!: Table<WorkoutExerciseRecord, string>;
  workoutSets!: Table<WorkoutSetRecord, string>;

  constructor() {
    super("ironlog-local-db");
    this.version(1).stores({
      appSettings: "id, syncStatus, updatedAt, deletedAt",
      exercises: "id, slug, muscleGroup, syncStatus, updatedAt, deletedAt",
      routines: "id, slug, sortOrder, syncStatus, updatedAt, deletedAt",
      routineExercises:
        "id, routineId, exerciseId, [routineId+order], syncStatus, updatedAt, deletedAt",
      workoutSessions:
        "id, routineId, startedAt, completedAt, syncStatus, updatedAt, deletedAt",
      workoutExercises:
        "id, sessionId, exerciseId, [sessionId+order], syncStatus, updatedAt, deletedAt",
      workoutSets:
        "id, workoutExerciseId, [workoutExerciseId+setNumber], syncStatus, updatedAt, deletedAt",
    });
  }
}

export const db = new IronlogDatabase();

export function generateId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}
