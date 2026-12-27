import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  calculateEpley1RM,
  calculateSessionVolumeKg,
  detectPersonalRecords,
  type SetPerformance,
  type SetType,
} from "@/lib/fitness";

const PatchSessionSchema = z.object({
  action: z.enum(["complete"]).optional(),
  name: z.string().trim().min(1).max(80).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  durationSec: z.number().int().min(1).max(86400).optional(),
});

async function buildExerciseContextMaps(sessionId: string, exerciseIds: string[]) {
  if (exerciseIds.length === 0) {
    return {
      previousByExerciseId: {} as Record<
        string,
        Array<{ setNumber: number; weightKg: number; reps: number; setType: string }>
      >,
      historyByExerciseId: {} as Record<string, SetPerformance[]>,
    };
  }

  const pastWorkoutExercises = await prisma.workoutExercise.findMany({
    where: {
      exerciseId: { in: exerciseIds },
      sessionId: { not: sessionId },
      session: { completedAt: { not: null } },
    },
    orderBy: { session: { completedAt: "desc" } },
    include: {
      sets: { orderBy: { setNumber: "asc" } },
    },
  });

  const previousByExerciseId: Record<
    string,
    Array<{ setNumber: number; weightKg: number; reps: number; setType: string }>
  > = {};
  const historyByExerciseId: Record<string, SetPerformance[]> = {};

  for (const we of pastWorkoutExercises) {
    const workingSets = we.sets.filter(
      (s) => s.completed && s.setType !== "WARMUP" && s.weightKg > 0 && s.reps > 0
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

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await prisma.workoutSession.findUnique({
      where: { id },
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

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const exerciseIds = Array.from(
      new Set(session.exercises.map((ex) => ex.exerciseId))
    );
    const { previousByExerciseId, historyByExerciseId } =
      await buildExerciseContextMaps(session.id, exerciseIds);

    let previousRoutineVolumeKg: number | null = null;
    if (session.routineId) {
      const prevRoutineSession = await prisma.workoutSession.findFirst({
        where: {
          routineId: session.routineId,
          id: { not: session.id },
          completedAt: { not: null },
        },
        orderBy: { completedAt: "desc" },
        select: { totalVolumeKg: true },
      });
      previousRoutineVolumeKg = prevRoutineSession?.totalVolumeKg ?? null;
    }

    return NextResponse.json({
      session,
      previousByExerciseId,
      historyByExerciseId,
      previousRoutineVolumeKg,
    });
  } catch (error) {
    console.error("GET /api/sessions/[id] error:", error);
    return NextResponse.json({ error: "Failed to fetch session" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = PatchSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid session update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const session = await prisma.workoutSession.findUnique({
      where: { id },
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

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (parsed.data.action !== "complete") {
      const updated = await prisma.workoutSession.update({
        where: { id },
        data: {
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
        },
      });
      return NextResponse.json({ session: updated });
    }

    const completedAt = new Date();
    const computedDuration =
      parsed.data.durationSec ??
      Math.max(60, Math.round((completedAt.getTime() - session.startedAt.getTime()) / 1000));

    const exerciseIds = Array.from(new Set(session.exercises.map((e) => e.exerciseId)));
    const { historyByExerciseId } = await buildExerciseContextMaps(session.id, exerciseIds);

    const allSets: SetPerformance[] = [];
    const prs: Array<{
      exerciseName: string;
      setNumber: number;
      weightKg: number;
      reps: number;
      estimated1RM: number | null;
      reasons: string[];
    }> = [];

    let workingSetsCount = 0;

    for (const we of session.exercises) {
      const runningHistory = [...(historyByExerciseId[we.exerciseId] ?? [])];

      for (const s of we.sets) {
        if (!s.completed || s.weightKg <= 0 || s.reps <= 0) continue;

        const perf: SetPerformance = {
          weightKg: s.weightKg,
          reps: s.reps,
          setType: s.setType as SetType,
          completed: true,
        };
        allSets.push(perf);

        if (s.setType === "WARMUP") {
          await prisma.workoutSet.update({
            where: { id: s.id },
            data: {
              estimated1RM: null,
              isWeightPR: false,
              is1RMPR: false,
              isVolumePR: false,
            },
          });
          continue;
        }

        workingSetsCount += 1;
        const prResult = detectPersonalRecords(perf, runningHistory);
        const estimated1RM = calculateEpley1RM(s.weightKg, s.reps);

        await prisma.workoutSet.update({
          where: { id: s.id },
          data: {
            estimated1RM,
            isWeightPR: prResult.isWeightPR,
            is1RMPR: prResult.is1RMPR,
            isVolumePR: prResult.isVolumePR,
          },
        });

        if (prResult.isAnyPR) {
          prs.push({
            exerciseName: we.exercise.name,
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

    const totalVolumeKg = calculateSessionVolumeKg(allSets);

    const updatedSession = await prisma.workoutSession.update({
      where: { id },
      data: {
        completedAt,
        durationSec: computedDuration,
        totalVolumeKg,
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      },
      include: {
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

    let previousRoutineVolumeKg: number | null = null;
    if (updatedSession.routineId) {
      const prevRoutine = await prisma.workoutSession.findFirst({
        where: {
          routineId: updatedSession.routineId,
          id: { not: updatedSession.id },
          completedAt: { not: null },
        },
        orderBy: { completedAt: "desc" },
        select: { totalVolumeKg: true },
      });
      previousRoutineVolumeKg = prevRoutine?.totalVolumeKg ?? null;
    }

    const volumeDeltaKg =
      previousRoutineVolumeKg !== null
        ? Math.round((totalVolumeKg - previousRoutineVolumeKg) * 100) / 100
        : null;

    return NextResponse.json({
      session: updatedSession,
      summary: {
        totalVolumeKg,
        previousRoutineVolumeKg,
        volumeDeltaKg,
        durationSec: computedDuration,
        workingSetsCount,
        prs,
      },
    });
  } catch (error) {
    console.error("PATCH /api/sessions/[id] error:", error);
    return NextResponse.json({ error: "Failed to update session" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.workoutSession.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/sessions/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete session" }, { status: 500 });
  }
}
