import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { MUSCLE_GROUPS, calculateEpley1RM } from "@/lib/fitness";

const CreateExerciseSchema = z.object({
  name: z.string().trim().min(2).max(80),
  muscleGroup: z.enum(MUSCLE_GROUPS),
  equipment: z.string().trim().min(2).max(40),
});

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const muscleGroup = searchParams.get("muscleGroup")?.trim() ?? "";
    const q = searchParams.get("q")?.trim().toLowerCase() ?? "";

    const exercises = await prisma.exercise.findMany({
      where: {
        ...(muscleGroup && muscleGroup !== "All" ? { muscleGroup } : {}),
      },
      orderBy: [{ muscleGroup: "asc" }, { name: "asc" }],
      include: {
        workoutExercises: {
          where: {
            session: { completedAt: { not: null } },
          },
          select: {
            session: { select: { completedAt: true } },
            sets: {
              where: { completed: true, setType: { not: "WARMUP" } },
              select: { weightKg: true, reps: true, estimated1RM: true },
            },
          },
        },
      },
    });

    const filtered = exercises
      .filter((ex) => {
        if (!q) return true;
        return (
          ex.name.toLowerCase().includes(q) ||
          ex.muscleGroup.toLowerCase().includes(q) ||
          ex.equipment.toLowerCase().includes(q)
        );
      })
      .map((ex) => {
        let bestWeightKg = 0;
        let best1RM = 0;
        let lastLoggedAt: Date | null = null;
        let totalWorkingSets = 0;

        for (const we of ex.workoutExercises) {
          if (
            we.session.completedAt &&
            (!lastLoggedAt || we.session.completedAt > lastLoggedAt)
          ) {
            lastLoggedAt = we.session.completedAt;
          }
          for (const s of we.sets) {
            totalWorkingSets += 1;
            if (s.weightKg > bestWeightKg) bestWeightKg = s.weightKg;
            const e1rm = s.estimated1RM ?? calculateEpley1RM(s.weightKg, s.reps);
            if (e1rm > best1RM) best1RM = e1rm;
          }
        }

        return {
          id: ex.id,
          slug: ex.slug,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          equipment: ex.equipment,
          isCustom: ex.isCustom,
          bestWeightKg,
          best1RM,
          lastLoggedAt,
          totalWorkingSets,
        };
      });

    return NextResponse.json({ exercises: filtered });
  } catch (error) {
    console.error("GET /api/exercises error:", error);
    return NextResponse.json({ error: "Failed to fetch exercises" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CreateExerciseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid exercise data", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const baseSlug = slugify(parsed.data.name) || "custom-exercise";
    const existing = await prisma.exercise.findUnique({ where: { slug: baseSlug } });
    const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const created = await prisma.exercise.create({
      data: {
        slug,
        name: parsed.data.name,
        muscleGroup: parsed.data.muscleGroup,
        equipment: parsed.data.equipment,
        isCustom: true,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/exercises error:", error);
    return NextResponse.json({ error: "Failed to create exercise" }, { status: 500 });
  }
}
