import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const RoutineExerciseInputSchema = z.object({
  exerciseId: z.string().min(1),
  targetSets: z.number().int().min(1).max(12).default(3),
  targetReps: z.string().trim().min(1).max(20).default("8-10"),
  restSeconds: z.number().int().min(15).max(600).default(90),
  pinnedNote: z.string().trim().max(240).nullable().optional(),
});

const UpdateRoutineSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(200).nullable().optional(),
  exercises: z.array(RoutineExerciseInputSchema).min(1).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const routine = await prisma.routine.findUnique({
      where: { id },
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
    return NextResponse.json(routine);
  } catch (error) {
    console.error("GET /api/routines/[id] error:", error);
    return NextResponse.json({ error: "Failed to fetch routine" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = UpdateRoutineSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid routine update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await prisma.routine.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Routine not found" }, { status: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (parsed.data.exercises) {
        await tx.routineExercise.deleteMany({ where: { routineId: id } });
        await tx.routineExercise.createMany({
          data: parsed.data.exercises.map((ex, idx) => ({
            routineId: id,
            exerciseId: ex.exerciseId,
            order: idx + 1,
            targetSets: ex.targetSets,
            targetReps: ex.targetReps,
            restSeconds: ex.restSeconds,
            pinnedNote: ex.pinnedNote?.trim() ? ex.pinnedNote.trim() : null,
          })),
        });
      }

      return tx.routine.update({
        where: { id },
        data: {
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(parsed.data.description !== undefined
            ? { description: parsed.data.description }
            : {}),
        },
        include: {
          exercises: {
            orderBy: { order: "asc" },
            include: { exercise: true },
          },
        },
      });
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/routines/[id] error:", error);
    return NextResponse.json({ error: "Failed to update routine" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.routine.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/routines/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete routine" }, { status: 500 });
  }
}
