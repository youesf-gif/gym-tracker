import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MUSCLE_GROUPS, calculateEpley1RM } from "@/lib/fitness";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedExerciseId = searchParams.get("exerciseId");

    const completedSessions = await prisma.workoutSession.findMany({
      where: { completedAt: { not: null } },
      orderBy: { completedAt: "asc" },
      include: {
        exercises: {
          include: {
            exercise: true,
            sets: {
              where: { completed: true },
              orderBy: { setNumber: "asc" },
            },
          },
        },
      },
    });

    const exerciseStatsMap = new Map<
      string,
      { id: string; name: string; muscleGroup: string; sessionCount: number }
    >();

    for (const s of completedSessions) {
      const seenInSession = new Set<string>();
      for (const we of s.exercises) {
        const hasWorkingSet = we.sets.some(
          (set) => set.setType !== "WARMUP" && set.weightKg > 0 && set.reps > 0
        );
        if (!hasWorkingSet) continue;

        const existing = exerciseStatsMap.get(we.exerciseId) ?? {
          id: we.exerciseId,
          name: we.exercise.name,
          muscleGroup: we.exercise.muscleGroup,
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

    const progression: Array<{
      sessionId: string;
      date: string;
      label: string;
      best1RM: number;
      maxWeightKg: number;
      volumeKg: number;
    }> = [];

    if (activeExerciseId) {
      for (const s of completedSessions) {
        const matching = s.exercises.filter((we) => we.exerciseId === activeExerciseId);
        if (matching.length === 0) continue;

        let best1RM = 0;
        let maxWeightKg = 0;
        let volumeKg = 0;

        for (const we of matching) {
          for (const set of we.sets) {
            if (set.setType === "WARMUP" || set.weightKg <= 0 || set.reps <= 0) continue;
            const e1rm = set.estimated1RM ?? calculateEpley1RM(set.weightKg, set.reps);
            if (e1rm > best1RM) best1RM = e1rm;
            if (set.weightKg > maxWeightKg) maxWeightKg = set.weightKg;
            volumeKg += set.weightKg * set.reps;
          }
        }

        if (best1RM > 0) {
          const d = s.completedAt!;
          progression.push({
            sessionId: s.id,
            date: d.toISOString(),
            label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
            best1RM: Math.round(best1RM * 100) / 100,
            maxWeightKg: Math.round(maxWeightKg * 100) / 100,
            volumeKg: Math.round(volumeKg),
          });
        }
      }
    }

    // Weekly effective sets per muscle group (rolling 7 days from latest session or today)
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const muscleCounts = new Map<string, number>();
    for (const mg of MUSCLE_GROUPS) {
      muscleCounts.set(mg, 0);
    }

    for (const s of completedSessions) {
      if (!s.completedAt || s.completedAt < sevenDaysAgo) continue;
      for (const we of s.exercises) {
        const workingSets = we.sets.filter(
          (set) => set.setType !== "WARMUP" && set.weightKg > 0 && set.reps > 0
        ).length;
        const mg = we.exercise.muscleGroup;
        muscleCounts.set(mg, (muscleCounts.get(mg) ?? 0) + workingSets);
      }
    }

    const weeklyMuscleSets = MUSCLE_GROUPS.map((mg) => ({
      muscleGroup: mg === "Hamstrings/Glutes" ? "Hams/Glutes" : mg,
      fullMuscleGroup: mg,
      sets: muscleCounts.get(mg) ?? 0,
    }));

    // Recent PRs (most recent 10)
    const prSets = await prisma.workoutSet.findMany({
      where: {
        completed: true,
        setType: { not: "WARMUP" },
        OR: [{ isWeightPR: true }, { is1RMPR: true }, { isVolumePR: true }],
      },
      orderBy: { completedAt: "desc" },
      take: 10,
      include: {
        workoutExercise: {
          include: {
            exercise: true,
            session: { select: { id: true, name: true, completedAt: true } },
          },
        },
      },
    });

    const recentPRs = prSets.map((set) => {
      const reasons: string[] = [];
      if (set.isWeightPR) reasons.push("Weight");
      if (set.is1RMPR) reasons.push("1RM");
      if (set.isVolumePR) reasons.push("Volume");
      return {
        id: set.id,
        exerciseId: set.workoutExercise.exerciseId,
        exerciseName: set.workoutExercise.exercise.name,
        muscleGroup: set.workoutExercise.exercise.muscleGroup,
        weightKg: set.weightKg,
        reps: set.reps,
        estimated1RM: set.estimated1RM,
        reasons,
        date: (set.workoutExercise.session.completedAt ?? set.completedAt)?.toISOString() ?? "",
      };
    });

    return NextResponse.json({
      exercisesWithData,
      activeExerciseId,
      progression,
      weeklyMuscleSets,
      recentPRs,
      totalCompletedSessions: completedSessions.length,
    });
  } catch (error) {
    console.error("GET /api/analytics error:", error);
    return NextResponse.json({ error: "Failed to load analytics" }, { status: 500 });
  }
}
