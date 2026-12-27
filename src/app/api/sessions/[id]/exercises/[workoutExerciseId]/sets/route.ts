import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const CreateSetSchema = z.object({
  setType: z.enum(["NORMAL", "WARMUP", "DROP", "FAILURE"]).optional(),
  weightKg: z.number().min(0).max(2000).optional(),
  reps: z.number().int().min(0).max(500).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; workoutExerciseId: string }> }
) {
  try {
    const { workoutExerciseId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = CreateSetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid set payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existingSets = await prisma.workoutSet.findMany({
      where: { workoutExerciseId },
      orderBy: { setNumber: "asc" },
    });

    const lastSet = existingSets[existingSets.length - 1];
    const nextNumber = (lastSet?.setNumber ?? 0) + 1;

    const lastWorkingSet = [...existingSets]
      .reverse()
      .find(
        (s) =>
          s.setType !== "WARMUP" &&
          s.weightKg >= 0 &&
          s.weightKg <= 2000 &&
          (s.weightKg > 0 || s.reps > 0)
      );
    const fallbackSet =
      lastWorkingSet ??
      [...existingSets]
        .reverse()
        .find((s) => s.weightKg >= 0 && s.weightKg <= 2000 && (s.weightKg > 0 || s.reps > 0));

    const created = await prisma.workoutSet.create({
      data: {
        workoutExerciseId,
        setNumber: nextNumber,
        setType: parsed.data.setType ?? "NORMAL",
        weightKg: parsed.data.weightKg ?? fallbackSet?.weightKg ?? 0,
        reps: parsed.data.reps ?? fallbackSet?.reps ?? 0,
        completed: false,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/sessions/[id]/exercises/[workoutExerciseId]/sets error:", error);
    return NextResponse.json({ error: "Failed to add set" }, { status: 500 });
  }
}
