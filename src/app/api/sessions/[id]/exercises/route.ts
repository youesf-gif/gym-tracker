import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const AddExerciseSchema = z.object({
  exerciseId: z.string().min(1),
  pinnedNote: z.string().trim().max(240).nullable().optional(),
  restSeconds: z.number().int().min(15).max(600).default(90),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await context.params;
    const body = await request.json();
    const parsed = AddExerciseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid exercise payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const maxOrder = await prisma.workoutExercise.aggregate({
      where: { sessionId },
      _max: { order: true },
    });
    const nextOrder = (maxOrder._max.order ?? 0) + 1;

    // Look up last completed performance for pre-filling set 1
    const lastPerf = await prisma.workoutExercise.findFirst({
      where: {
        exerciseId: parsed.data.exerciseId,
        sessionId: { not: sessionId },
        session: { completedAt: { not: null } },
      },
      orderBy: { session: { completedAt: "desc" } },
      include: {
        sets: {
          where: { completed: true, setType: { not: "WARMUP" } },
          orderBy: { setNumber: "asc" },
        },
      },
    });

    const firstPrev = lastPerf?.sets[0];

    const created = await prisma.workoutExercise.create({
      data: {
        sessionId,
        exerciseId: parsed.data.exerciseId,
        order: nextOrder,
        pinnedNote: parsed.data.pinnedNote ?? null,
        restSeconds: parsed.data.restSeconds,
        sets: {
          create: [
            {
              setNumber: 1,
              setType: "NORMAL",
              weightKg: firstPrev ? firstPrev.weightKg : 0,
              reps: firstPrev ? firstPrev.reps : 0,
              completed: false,
            },
          ],
        },
      },
      include: {
        exercise: true,
        originalExercise: true,
        sets: { orderBy: { setNumber: "asc" } },
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/sessions/[id]/exercises error:", error);
    return NextResponse.json({ error: "Failed to add exercise" }, { status: 500 });
  }
}
