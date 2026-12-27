import { db } from "./db";
import {
  DEFAULT_EXERCISES,
  STARTER_ROUTINES,
  STARTER_ROUTINE_EXERCISES,
  STARTER_SEED_EPOCH,
} from "./default-seed";

let seedPromise: Promise<void> | null = null;

/**
 * Seeds default exercises, starter 4-day Upper/Lower routines, and default settings
 * into IndexedDB on first launch if the local database is empty.
 * Never overwrites existing user data.
 */
export function ensureLocalSeeded(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.resolve();
  }
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = db
    .transaction(
      "rw",
      [db.appSettings, db.exercises, db.routines, db.routineExercises],
      async () => {
        const existingSettings = await db.appSettings.get("default");
        if (!existingSettings) {
          await db.appSettings.put({
            id: "default",
            unit: "kg",
            defaultRestSec: 90,
            defaultBarWeightKg: 20,
            updatedAt: STARTER_SEED_EPOCH,
            deletedAt: null,
            syncStatus: "pending",
          });
        }

        const [exCount, routineCount] = await Promise.all([
          db.exercises.count(),
          db.routines.count(),
        ]);

        if (exCount === 0 && routineCount === 0) {
          await db.exercises.bulkAdd(
            DEFAULT_EXERCISES.map((ex) => ({
              ...ex,
              isCustom: false,
              createdAt: STARTER_SEED_EPOCH,
              updatedAt: STARTER_SEED_EPOCH,
              deletedAt: null,
              syncStatus: "pending" as const,
            }))
          );

          await db.routines.bulkAdd(
            STARTER_ROUTINES.map((r) => ({
              ...r,
              createdAt: STARTER_SEED_EPOCH,
              updatedAt: STARTER_SEED_EPOCH,
              deletedAt: null,
              syncStatus: "pending" as const,
            }))
          );

          await db.routineExercises.bulkAdd(
            STARTER_ROUTINE_EXERCISES.map((re) => ({
              ...re,
              updatedAt: STARTER_SEED_EPOCH,
              deletedAt: null,
              syncStatus: "pending" as const,
            }))
          );
        }
      }
    )
    .catch((err) => {
      seedPromise = null;
      throw err;
    });

  return seedPromise;
}
