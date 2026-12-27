import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  calculateEpley1RM,
  detectPersonalRecords,
  type SetPerformance,
  type SetType,
} from "@/lib/fitness";

const PatchSetSchema = z.object({
  setType: z.enum(["NORMAL", "WARMUP", "DROP", "FAILURE"]).optional(),
  weightKg: z.number().min(0).max(2000).optional(),
  reps: z.number().int().min(0).max(500).optional(),
  completed: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; setId: string }> }
) {
  try {
    const { id: sessionId, setId } = await context.params;
    const body = await request.json();
    const parsed = PatchSetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid set update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const currentSet = await prisma.workoutSet.findUnique({
      where: { id: setId },
      include: {
        workoutExercise: true,
      },
    });

    if (!currentSet) {
      return NextResponse.json({ error: "Set not found" }, { status: 404 });
    }

    const nextSetType = (parsed.data.setType ?? currentSet.setType) as SetType;
    const nextWeightKg = parsed.data.weightKg ?? currentSet.weightKg;
    const nextReps = parsed.data.reps ?? currentSet.reps;
    const nextCompleted = parsed.data.completed ?? currentSet.completed;

    let estimated1RM: number | null = null;
    let isWeightPR = false;
    let is1RMPR = false;
    let isVolumePR = false;

    if (nextCompleted && nextSetType !== "WARMUP" && nextWeightKg > 0 && nextReps > 0) {
      estimated1RM = calculateEpley1RM(nextWeightKg, nextReps);

      // Historical completed working sets for this exercise (excluding current set)
      const historicalRows = await prisma.workoutSet.findMany({
        where: {
          id: { not: setId },
          completed: true,
          setType: { not: "WARMUP" },
          workoutExercise: {
            exerciseId: currentSet.workoutExercise.exerciseId,
            OR: [
              { session: { completedAt: { not: null } } },
              { sessionId },
            ],
          },
        },
        select: {
          weightKg: true,
          reps: true,
          setType: true,
          completed: true,
        },
      });

      const history: SetPerformance[] = historicalRows.map((row) => ({
        weightKg: row.weightKg,
        reps: row.reps,
        setType: row.setType as SetType,
        completed: row.completed,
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

    const updated = await prisma.workoutSet.update({
      where: { id: setId },
      data: {
        setType: nextSetType,
        weightKg: nextWeightKg,
        reps: nextReps,
        completed: nextCompleted,
        completedAt: nextCompleted ? currentSet.completedAt ?? new Date() : null,
        estimated1RM,
        isWeightPR,
        is1RMPR,
        isVolumePR,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/sessions/[id]/sets/[setId] error:", error);
    return NextResponse.json({ error: "Failed to update set" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; setId: string }> }
) {
  try {
    const { setId } = await context.params;
    const target = await prisma.workoutSet.findUnique({ where: { id: setId } });
    if (!target) {
      return NextResponse.json({ error: "Set not found" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.workoutSet.delete({ where: { id: setId } });
      const remaining = await tx.workoutSet.findMany({
        where: { workoutExerciseId: target.workoutExerciseId },
        orderBy: { setNumber: "asc" },
      });
      for (let i = 0; i < remaining.length; i++) {
        if (remaining[i].setNumber !== i + 1) {
          await tx.workoutSet.update({
            where: { id: remaining[i].id },
            data: { setNumber: i + 1 },
          });
        }
      }
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/sessions/[id]/sets/[setId] error:", error);
    return NextResponse.json({ error: "Failed to delete set" }, { status: 500 });
  }
}
