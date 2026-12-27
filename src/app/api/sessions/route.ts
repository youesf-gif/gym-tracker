import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const CreateSessionSchema = z.object({
  routineId: z.string().optional().nullable(),
  name: z.string().trim().min(1).max(80).optional(),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const whereClause =
      status === "active"
        ? { completedAt: null }
        : status === "completed"
          ? { completedAt: { not: null } }
          : {};

    const sessions = await prisma.workoutSession.findMany({
      where: whereClause,
      orderBy:
        status === "active" ? { startedAt: "desc" } : { completedAt: "desc" },
      include: {
        routine: { select: { id: true, name: true } },
        exercises: {
          orderBy: { order: "asc" },
          include: {
            exercise: true,
            originalExercise: true,
            sets: { orderBy: { setNumber: "asc" } },
          },
        },
      },
    });

    // Compute volume delta vs chronologically previous completed session of the same routine
    const completedDesc = sessions.filter((s) => s.completedAt !== null);
    const byRoutineAsc = new Map<string, typeof completedDesc>();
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

    const enriched = sessions.map((s) => {
      let prCount = 0;
      let workingSetCount = 0;
      for (const ex of s.exercises) {
        for (const set of ex.sets) {
          if (set.completed && set.setType !== "WARMUP") {
            workingSetCount += 1;
            if (set.isWeightPR || set.is1RMPR || set.isVolumePR) {
              prCount += 1;
            }
          }
        }
      }
      const previousRoutineVolumeKg = prevVolumeMap.get(s.id) ?? null;
      const volumeDeltaKg =
        previousRoutineVolumeKg !== null
          ? Math.round((s.totalVolumeKg - previousRoutineVolumeKg) * 100) / 100
          : null;

      return {
        ...s,
        prCount,
        workingSetCount,
        previousRoutineVolumeKg,
        volumeDeltaKg,
      };
    });

    return NextResponse.json({ sessions: enriched });
  } catch (error) {
    console.error("GET /api/sessions error:", error);
    return NextResponse.json({ error: "Failed to fetch sessions" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = CreateSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid session payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { routineId, name } = parsed.data;

    if (!routineId) {
      const created = await prisma.workoutSession.create({
        data: {
          name: name ?? "Freestyle Session",
        },
        include: {
          exercises: {
            include: { exercise: true, sets: true },
          },
        },
      });
      return NextResponse.json(created, { status: 201 });
    }

    const routine = await prisma.routine.findUnique({
      where: { id: routineId },
      include: {
        exercises: {
          orderBy: { order: "asc" },
          include: { exercise: true },
        },
      },
    });

    if (!routine) {
      return NextResponse.json({ error: "Routine not found" }, { status: 404 });
    }

    // Look up most recent completed performance for each exercise in the routine
    const exerciseIds = routine.exercises.map((re) => re.exerciseId);
    const recentWorkouts = await prisma.workoutExercise.findMany({
      where: {
        exerciseId: { in: exerciseIds },
        session: { completedAt: { not: null } },
      },
      orderBy: { session: { completedAt: "desc" } },
      include: {
        sets: { orderBy: { setNumber: "asc" } },
      },
    });

    const latestByExercise = new Map<
      string,
      Array<{ weightKg: number; reps: number; setType: string }>
    >();
    for (const we of recentWorkouts) {
      if (latestByExercise.has(we.exerciseId)) continue;
      const workingSets = we.sets.filter((s) => s.completed && s.setType !== "WARMUP");
      if (workingSets.length > 0) {
        latestByExercise.set(
          we.exerciseId,
          workingSets.map((s) => ({
            weightKg: s.weightKg,
            reps: s.reps,
            setType: s.setType,
          }))
        );
      }
    }

    const created = await prisma.workoutSession.create({
      data: {
        name: name ?? routine.name,
        routineId: routine.id,
        exercises: {
          create: routine.exercises.map((re, idx) => {
            const prevSets = latestByExercise.get(re.exerciseId) ?? [];
            const setCount = Math.max(re.targetSets, 1);

            const setsCreate = Array.from({ length: setCount }, (_, sIdx) => {
              const fallbackPrev = prevSets[sIdx] ?? prevSets[prevSets.length - 1];
              return {
                setNumber: sIdx + 1,
                setType: "NORMAL",
                weightKg: fallbackPrev ? fallbackPrev.weightKg : 0,
                reps: fallbackPrev ? fallbackPrev.reps : 0,
                completed: false,
              };
            });

            return {
              exerciseId: re.exerciseId,
              order: idx + 1,
              pinnedNote: re.pinnedNote,
              restSeconds: re.restSeconds,
              sets: {
                create: setsCreate,
              },
            };
          }),
        },
      },
      include: {
        exercises: {
          orderBy: { order: "asc" },
          include: {
            exercise: true,
            sets: { orderBy: { setNumber: "asc" } },
          },
        },
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/sessions error:", error);
    return NextResponse.json({ error: "Failed to start workout" }, { status: 500 });
  }
}
