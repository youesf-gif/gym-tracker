import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const UpdateSettingsSchema = z.object({
  unit: z.enum(["kg", "lbs"]).optional(),
  defaultRestSec: z.number().int().min(15).max(600).optional(),
  defaultBarWeightKg: z.number().min(0).max(100).optional(),
});

async function getOrCreateSettings() {
  let settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
  if (!settings) {
    settings = await prisma.appSettings.create({
      data: {
        id: "default",
        unit: "kg",
        defaultRestSec: 90,
        defaultBarWeightKg: 20,
      },
    });
  }
  return settings;
}

export async function GET() {
  try {
    const settings = await getOrCreateSettings();
    return NextResponse.json(settings);
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const parsed = UpdateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid settings payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    await getOrCreateSettings();
    const updated = await prisma.appSettings.update({
      where: { id: "default" },
      data: parsed.data,
    });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/settings error:", error);
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
