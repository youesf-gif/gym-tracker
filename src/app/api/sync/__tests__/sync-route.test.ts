import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_EXERCISES, STARTER_ROUTINES } from "@/lib/default-seed";

interface RowMap {
  appSettings: Map<string, Record<string, unknown>>;
  exercises: Map<string, Record<string, unknown>>;
  routines: Map<string, Record<string, unknown>>;
  routineExercises: Map<string, Record<string, unknown>>;
  workoutSessions: Map<string, Record<string, unknown>>;
  workoutExercises: Map<string, Record<string, unknown>>;
  workoutSets: Map<string, Record<string, unknown>>;
}

const { mockStore, makeTableMock } = vi.hoisted(() => {
  const store: RowMap = {
    appSettings: new Map(),
    exercises: new Map(),
    routines: new Map(),
    routineExercises: new Map(),
    workoutSessions: new Map(),
    workoutExercises: new Map(),
    workoutSets: new Map(),
  };

  function createTableMock(tableName: keyof RowMap) {
    const tbl = store[tableName];
    return {
      findMany: vi.fn(async ({ where }: { where?: Record<string, unknown> } = {}) => {
        const all = Array.from(tbl.values());
        if (!where) return all;
        const idFilter = where.id as { in?: string[] } | undefined;
        if (idFilter?.in) {
          const set = new Set(idFilter.in);
          return all.filter((r) => set.has(String(r.id)));
        }
        return all;
      }),
      findFirst: vi.fn(async ({ where }: { where?: Record<string, unknown> } = {}) => {
        const all = Array.from(tbl.values());
        if (!where) return all[0] ?? null;
        return (
          all.find((r) => {
            if (where.slug && r.slug !== where.slug) return false;
            const idObj = where.id as { not?: string } | undefined;
            if (idObj?.not && r.id === idObj.not) return false;
            return true;
          }) ?? null
        );
      }),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        tbl.set(String(data.id), { ...data });
        return data;
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const prev = tbl.get(where.id) ?? {};
          const next = { ...prev, ...data };
          tbl.set(where.id, next);
          return next;
        }
      ),
      upsert: vi.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { id: string };
          create: Record<string, unknown>;
          update: Record<string, unknown>;
        }) => {
          const prev = tbl.get(where.id);
          if (!prev) {
            if (tableName === "workoutSessions" && create.routineId) {
              if (!store.routines.has(String(create.routineId))) {
                throw new Error("P2003: WorkoutSession_routineId_fkey");
              }
            }
            if (tableName === "workoutExercises") {
              if (!store.workoutSessions.has(String(create.sessionId))) {
                throw new Error("P2003: WorkoutExercise_sessionId_fkey");
              }
              if (!store.exercises.has(String(create.exerciseId))) {
                throw new Error("P2003: WorkoutExercise_exerciseId_fkey");
              }
            }
            if (tableName === "workoutSets") {
              if (
                !store.workoutExercises.has(String(create.workoutExerciseId))
              ) {
                throw new Error("P2003: WorkoutSet_workoutExerciseId_fkey");
              }
            }
            tbl.set(where.id, { ...create });
            return create;
          }
          const next = { ...prev, ...update };
          tbl.set(where.id, next);
          return next;
        }
      ),
    };
  }

  return { mockStore: store, makeTableMock: createTableMock };
});

vi.mock("@/lib/prisma", () => {
  const tx = {
    appSettings: makeTableMock("appSettings"),
    exercise: makeTableMock("exercises"),
    routine: makeTableMock("routines"),
    routineExercise: makeTableMock("routineExercises"),
    workoutSession: makeTableMock("workoutSessions"),
    workoutExercise: makeTableMock("workoutExercises"),
    workoutSet: makeTableMock("workoutSets"),
  };
  return {
    prisma: {
      $transaction: vi.fn(
        async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)
      ),
    },
  };
});

import { POST } from "../route";

describe("POST /api/sync FK safety", () => {
  beforeEach(() => {
    process.env.SYNC_SECRET_KEY = "test-secret";
    mockStore.appSettings.clear();
    mockStore.exercises.clear();
    mockStore.routines.clear();
    mockStore.routineExercises.clear();
    mockStore.workoutSessions.clear();
    mockStore.workoutExercises.clear();
    mockStore.workoutSets.clear();
  });

  const makeReq = (body: unknown) =>
    new Request("http://localhost/api/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Sync-Key": "test-secret",
      },
      body: JSON.stringify(body),
    });

  it("syncs a session created from a starter routine against an empty cloud DB in FK order", async () => {
    const starterEx = DEFAULT_EXERCISES[0];
    const starterRoutine = STARTER_ROUTINES[0];

    const res = await POST(
      makeReq({
        lastSyncedAt: null,
        changes: {
          exercises: [
            {
              ...starterEx,
              isCustom: false,
              createdAt: "2025-01-01T00:00:00.000Z",
              updatedAt: "2025-01-01T00:00:00.000Z",
              deletedAt: null,
            },
          ],
          routines: [
            {
              ...starterRoutine,
              createdAt: "2025-01-01T00:00:00.000Z",
              updatedAt: "2025-01-01T00:00:00.000Z",
              deletedAt: null,
            },
          ],
          workoutSessions: [
            {
              id: "sess-starter-1",
              name: "Upper A",
              routineId: starterRoutine.id,
              startedAt: "2026-01-02T10:00:00.000Z",
              completedAt: null,
              durationSec: null,
              totalVolumeKg: 0,
              notes: null,
              updatedAt: "2026-01-02T10:00:00.000Z",
              deletedAt: null,
            },
          ],
          workoutExercises: [
            {
              id: "we-starter-1",
              sessionId: "sess-starter-1",
              exerciseId: starterEx.id,
              originalExerciseId: null,
              order: 1,
              pinnedNote: null,
              restSeconds: 150,
              updatedAt: "2026-01-02T10:00:00.000Z",
              deletedAt: null,
            },
          ],
          workoutSets: [
            {
              id: "set-starter-1",
              workoutExerciseId: "we-starter-1",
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
            },
          ],
        },
      })
    );

    expect(res.status).toBe(200);
    expect(mockStore.workoutSessions.get("sess-starter-1")?.routineId).toBe(
      starterRoutine.id
    );
    expect(mockStore.workoutSets.has("set-starter-1")).toBe(true);
  });

  it("safely nulls out missing routineId and auto-creates canonical exercise instead of failing with P2003", async () => {
    const starterEx = DEFAULT_EXERCISES[0];

    const res = await POST(
      makeReq({
        lastSyncedAt: "2026-01-01T00:00:00.000Z",
        changes: {
          workoutSessions: [
            {
              id: "sess-orphan-routine",
              name: "Upper A",
              routineId: "missing-routine-id",
              startedAt: "2026-01-02T10:00:00.000Z",
              completedAt: null,
              durationSec: null,
              totalVolumeKg: 0,
              notes: null,
              updatedAt: "2026-01-02T10:00:00.000Z",
              deletedAt: null,
            },
            {
              id: "sess-blank",
              name: "Freestyle",
              routineId: "",
              startedAt: "2026-01-02T11:00:00.000Z",
              completedAt: null,
              durationSec: null,
              totalVolumeKg: 0,
              notes: null,
              updatedAt: "2026-01-02T11:00:00.000Z",
              deletedAt: null,
            },
          ],
          workoutExercises: [
            {
              id: "we-default-ex",
              sessionId: "sess-orphan-routine",
              exerciseId: starterEx.id,
              originalExerciseId: "missing-orig-ex",
              order: 1,
              pinnedNote: null,
              restSeconds: 90,
              updatedAt: "2026-01-02T10:00:00.000Z",
              deletedAt: null,
            },
            {
              id: "we-unknown-ex",
              sessionId: "sess-orphan-routine",
              exerciseId: "completely-unknown-ex",
              originalExerciseId: null,
              order: 2,
              pinnedNote: null,
              restSeconds: 90,
              updatedAt: "2026-01-02T10:00:00.000Z",
              deletedAt: null,
            },
          ],
        },
      })
    );

    expect(res.status).toBe(200);
    expect(
      mockStore.workoutSessions.get("sess-orphan-routine")?.routineId
    ).toBeNull();
    expect(mockStore.workoutSessions.get("sess-blank")?.routineId).toBeNull();
    expect(mockStore.exercises.has(starterEx.id)).toBe(true);
    expect(
      mockStore.workoutExercises.get("we-default-ex")?.originalExerciseId
    ).toBeNull();
    expect(mockStore.workoutExercises.has("we-unknown-ex")).toBe(false);
  });
});
