import type { SetType } from "./fitness";
import { displayToKg, round2, type WeightUnit } from "./units";

export const MAX_WEIGHT_KG = 2000;
export const MAX_REPS = 500;

export interface LoggerSetLike {
  id: string;
  setNumber: number;
  setType: SetType;
  weightKg: number;
  reps: number;
}

export interface PrevSetLike {
  setNumber: number;
  weightKg: number;
  reps: number;
  setType: string;
}

export interface ComputedSetDisplay {
  setId: string;
  workingSetNumber: number | null;
  warmupNumber: number | null;
  badgeLabel: string;
  previous: PrevSetLike | null;
}

export function isValidWeightKg(weightKg: number): boolean {
  return Number.isFinite(weightKg) && weightKg >= 0 && weightKg <= MAX_WEIGHT_KG;
}

export function clampWeightKg(weightKg: number): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return 0;
  return Math.min(MAX_WEIGHT_KG, round2(weightKg));
}

export function clampReps(reps: number): number {
  if (!Number.isFinite(reps) || reps <= 0) return 0;
  return Math.min(MAX_REPS, Math.floor(reps));
}

/**
 * Computes working set numbering (excluding WARMUP), badge labels, and
 * accurately aligned PREVIOUS set entries for an exercise's sets.
 */
export function computeExerciseSetDisplay(
  sets: readonly LoggerSetLike[],
  prevSets: readonly PrevSetLike[]
): ComputedSetDisplay[] {
  let workingCount = 0;
  let warmupCount = 0;

  return sets.map((s) => {
    if (s.setType === "WARMUP") {
      warmupCount += 1;
      return {
        setId: s.id,
        workingSetNumber: null,
        warmupNumber: warmupCount,
        badgeLabel: "W",
        previous: null,
      };
    }

    workingCount += 1;
    const badgeLabel =
      s.setType === "DROP"
        ? "D"
        : s.setType === "FAILURE"
          ? "F"
          : String(workingCount);

    return {
      setId: s.id,
      workingSetNumber: workingCount,
      warmupNumber: null,
      badgeLabel,
      previous: prevSets[workingCount - 1] ?? null,
    };
  });
}

/**
 * Formats the active set label for the top quick-stepper bar.
 */
export function formatStepperSetLabel(
  setType: SetType,
  workingSetNumber: number | null,
  warmupNumber: number | null
): string {
  if (setType === "WARMUP") {
    const prefix = warmupNumber && warmupNumber > 1 ? `W${warmupNumber}` : "W";
    return `${prefix} · Warm-up`;
  }
  const num = workingSetNumber ?? 1;
  if (setType === "DROP") {
    return `SET ${num} · Drop Set`;
  }
  if (setType === "FAILURE") {
    return `SET ${num} · Failure`;
  }
  return `SET ${num}`;
}

/**
 * Resolves defaults for `+ ADD SET`: always creates a NORMAL set and inherits
 * weight/reps from the last valid non-warmup set (falling back to any last
 * populated set or the corresponding previous-session working set).
 */
export function resolveNewSetDefaults(
  sets: readonly LoggerSetLike[],
  prevSets: readonly PrevSetLike[]
): { setType: "NORMAL"; weightKg: number; reps: number } {
  const validWorking = [...sets]
    .reverse()
    .find(
      (s) =>
        s.setType !== "WARMUP" &&
        isValidWeightKg(s.weightKg) &&
        (s.weightKg > 0 || s.reps > 0)
    );

  if (validWorking) {
    return {
      setType: "NORMAL",
      weightKg: clampWeightKg(validWorking.weightKg),
      reps: clampReps(validWorking.reps),
    };
  }

  const anyPopulated = [...sets]
    .reverse()
    .find(
      (s) => isValidWeightKg(s.weightKg) && (s.weightKg > 0 || s.reps > 0)
    );

  if (anyPopulated) {
    return {
      setType: "NORMAL",
      weightKg: clampWeightKg(anyPopulated.weightKg),
      reps: clampReps(anyPopulated.reps),
    };
  }

  const workingCount = sets.filter((s) => s.setType !== "WARMUP").length;
  const fallbackPrev =
    prevSets[workingCount] ?? prevSets[prevSets.length - 1] ?? null;

  if (fallbackPrev) {
    return {
      setType: "NORMAL",
      weightKg: clampWeightKg(fallbackPrev.weightKg),
      reps: clampReps(fallbackPrev.reps),
    };
  }

  return { setType: "NORMAL", weightKg: 0, reps: 0 };
}

/**
 * Validates raw weight input drafts (allows empty, digits, and up to 2 decimal places).
 */
export function sanitizeWeightDraft(raw: string): boolean {
  if (raw === "") return true;
  return /^\d*\.?\d{0,2}$/.test(raw);
}

/**
 * Parses a valid weight draft string into clamped kg, or returns null if the
 * draft is not a valid in-range number.
 */
export function parseWeightDraftToKg(
  raw: string,
  unit: WeightUnit
): number | null {
  if (!sanitizeWeightDraft(raw)) return null;
  if (raw === "") return 0;
  if (raw === ".") return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  const kg = displayToKg(parsed, unit);
  if (!isValidWeightKg(kg)) return null;
  return kg;
}

/**
 * Validates raw reps input drafts (empty or up to 3 digits).
 */
export function sanitizeRepsDraft(raw: string): boolean {
  if (raw === "") return true;
  return /^\d{0,3}$/.test(raw);
}

/**
 * Parses a valid reps draft string into clamped integer reps, or returns null.
 */
export function parseRepsDraft(raw: string): number | null {
  if (!sanitizeRepsDraft(raw)) return null;
  if (raw === "") return 0;
  const parsed = parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return clampReps(parsed);
}
