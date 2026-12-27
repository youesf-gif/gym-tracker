import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const PatchWorkoutExerciseSchema = z.object({
  exerciseId: z.string().min(1).optional(),
  pinnedNote: z.string().trim().max(240).nullable().optional(),
  restSeconds: z.number().int().min(15).max(600).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; workoutExerciseId: string }> }
) {
  try {
    const { workoutExerciseId } = await context.params;
    const body = await request.json();
    const parsed = PatchWorkoutExerciseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await prisma.workoutExercise.findUnique({
      where: { id: workoutExerciseId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Workout exercise not found" }, { status: 404 });
    }

    const data: {
      exerciseId?: string;
      originalExerciseId?: string | null;
      pinnedNote?: string | null;
      restSeconds?: number;
    } = {};

    if (parsed.data.exerciseId && parsed.data.exerciseId !== existing.exerciseId) {
      data.exerciseId = parsed.data.exerciseId;
      // Preserve the original routine exercise ID on first swap
      if (!existing.originalExerciseId) {
        data.originalExerciseId = existing.exerciseId;
      } else if (parsed.data.exerciseId === existing.originalExerciseId) {
        // Swapping back to the original exercise clears the swap marker
        data.originalExerciseId = null;
      }
    }

    if (parsed.data.pinnedNote !== undefined) {
      data.pinnedNote = parsed.data.pinnedNote;
    }
    if (parsed.data.restSeconds !== undefined) {
      data.restSeconds = parsed.data.restSeconds;
    }

    const updated = await prisma.workoutExercise.update({
      where: { id: workoutExerciseId },
      data,
      include: {
        exercise: true,
        originalExercise: true,
        sets: { orderBy: { setNumber: "asc" } },
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/sessions/[id]/exercises/[workoutExerciseId] error:", error);
    return NextResponse.json({ error: "Failed to update workout exercise" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; workoutExerciseId: string }> }
) {
  try {
    const { workoutExerciseId } = await context.params;
    await prisma.workoutExercise.delete({ where: { id: workoutExerciseId } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/sessions/[id]/exercises/[workoutExerciseId] error:", error);
    return NextResponse.json({ error: "Failed to remove workout exercise" }, { status: 500 });
  }
}
