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

const CreateRoutineSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(200).nullable().optional(),
  exercises: z.array(RoutineExerciseInputSchema).min(1),
});

export async function GET() {
  try {
    const routines = await prisma.routine.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        exercises: {
          orderBy: { order: "asc" },
          include: { exercise: true },
        },
        sessions: {
          where: { completedAt: { not: null } },
          orderBy: { completedAt: "desc" },
          take: 1,
          select: { id: true, completedAt: true, totalVolumeKg: true },
        },
      },
    });

    const formatted = routines.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description,
      sortOrder: r.sortOrder,
      exercises: r.exercises,
      lastSession: r.sessions[0] ?? null,
    }));

    return NextResponse.json({ routines: formatted });
  } catch (error) {
    console.error("GET /api/routines error:", error);
    return NextResponse.json({ error: "Failed to load routines" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CreateRoutineSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid routine payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const maxSort = await prisma.routine.aggregate({ _max: { sortOrder: true } });
    const nextSort = (maxSort._max.sortOrder ?? 0) + 1;

    const created = await prisma.routine.create({
      data: {
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        sortOrder: nextSort,
        exercises: {
          create: parsed.data.exercises.map((ex, idx) => ({
            exerciseId: ex.exerciseId,
            order: idx + 1,
            targetSets: ex.targetSets,
            targetReps: ex.targetReps,
            restSeconds: ex.restSeconds,
            pinnedNote: ex.pinnedNote?.trim() ? ex.pinnedNote.trim() : null,
          })),
        },
      },
      include: {
        exercises: {
          orderBy: { order: "asc" },
          include: { exercise: true },
        },
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/routines error:", error);
    return NextResponse.json({ error: "Failed to create routine" }, { status: 500 });
  }
}
