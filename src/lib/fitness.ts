import { round2, type WeightUnit } from "./units";

export const MUSCLE_GROUPS = [
  "Chest",
  "Back",
  "Quads",
  "Hamstrings/Glutes",
  "Shoulders",
  "Arms",
  "Core",
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export type SetType = "NORMAL" | "WARMUP" | "DROP" | "FAILURE";

export const KG_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;
export const LBS_PLATES = [45, 35, 25, 10, 5, 2.5] as const;

export interface PlateCount {
  weight: number;
  count: number;
}

export interface PlateCalculationResult {
  platesPerSide: PlateCount[];
  orderedPlatesPerSide: number[];
  totalPlateWeightPerSide: number;
  achievableWeight: number;
  remainder: number;
  isUnderBarWeight: boolean;
  barWeight: number;
  targetWeight: number;
  unit: WeightUnit;
}

export interface SetPerformance {
  weightKg: number;
  reps: number;
  setType: SetType;
  completed?: boolean;
}

export interface SetMetrics {
  estimated1RM: number | null;
  volumeKg: number;
  countsForStats: boolean;
}

export interface PRResult {
  isWeightPR: boolean;
  is1RMPR: boolean;
  isVolumePR: boolean;
  isAnyPR: boolean;
  estimated1RM: number | null;
  setVolume: number;
  reasons: Array<"WEIGHT" | "1RM" | "VOLUME">;
}

/**
 * Epley 1RM formula: weight * (1 + reps / 30), returning exact weight for 1 rep.
 */
export function calculateEpley1RM(weight: number, reps: number): number {
  if (!Number.isFinite(weight) || !Number.isFinite(reps) || weight <= 0 || reps <= 0) {
    return 0;
  }
  if (reps === 1) {
    return round2(weight);
  }
  return round2(weight * (1 + reps / 30));
}

/**
 * Calculates derived set metrics. Warm-up sets are excluded from volume and 1RM tracking.
 */
export function calculateSetMetrics(
  weightKg: number,
  reps: number,
  setType: SetType
): SetMetrics {
  if (setType === "WARMUP" || weightKg <= 0 || reps <= 0) {
    return {
      estimated1RM: null,
      volumeKg: 0,
      countsForStats: false,
    };
  }

  return {
    estimated1RM: calculateEpley1RM(weightKg, reps),
    volumeKg: round2(weightKg * reps),
    countsForStats: true,
  };
}

/**
 * Sums total working volume in kg across completed non-warmup sets.
 */
export function calculateSessionVolumeKg(sets: SetPerformance[]): number {
  let total = 0;
  for (const s of sets) {
    if (s.completed === false) continue;
    if (s.setType === "WARMUP") continue;
    if (s.weightKg <= 0 || s.reps <= 0) continue;
    total += s.weightKg * s.reps;
  }
  return round2(total);
}

/**
 * Computes greedy per-side barbell plate loading using integer hundredths to avoid float drift.
 */
export function calculateBarbellPlates(
  targetWeight: number,
  barWeight: number,
  unit: WeightUnit = "kg",
  availablePlates?: readonly number[]
): PlateCalculationResult {
  const safeTarget = Number.isFinite(targetWeight) && targetWeight > 0 ? round2(targetWeight) : 0;
  const safeBar = Number.isFinite(barWeight) && barWeight >= 0 ? round2(barWeight) : 0;
  const plateSet = availablePlates
    ? [...availablePlates].filter((p) => p > 0).sort((a, b) => b - a)
    : unit === "kg"
      ? [...KG_PLATES]
      : [...LBS_PLATES];

  if (safeTarget <= safeBar) {
    return {
      platesPerSide: [],
      orderedPlatesPerSide: [],
      totalPlateWeightPerSide: 0,
      achievableWeight: safeBar,
      remainder: 0,
      isUnderBarWeight: safeTarget < safeBar,
      barWeight: safeBar,
      targetWeight: safeTarget,
      unit,
    };
  }

  const targetUnits = Math.round(safeTarget * 100);
  const barUnits = Math.round(safeBar * 100);
  let remainingPerSideUnits = Math.floor((targetUnits - barUnits) / 2);

  const platesPerSide: PlateCount[] = [];
  const orderedPlatesPerSide: number[] = [];
  let loadedPerSideUnits = 0;

  for (const plate of plateSet) {
    const plateUnits = Math.round(plate * 100);
    if (plateUnits <= 0 || remainingPerSideUnits < plateUnits) continue;

    const count = Math.floor(remainingPerSideUnits / plateUnits);
    if (count > 0) {
      platesPerSide.push({ weight: plate, count });
      for (let i = 0; i < count; i++) {
        orderedPlatesPerSide.push(plate);
      }
      const usedUnits = count * plateUnits;
      loadedPerSideUnits += usedUnits;
      remainingPerSideUnits -= usedUnits;
    }
  }

  const totalPlateWeightPerSide = round2(loadedPerSideUnits / 100);
  const achievableWeight = round2(safeBar + totalPlateWeightPerSide * 2);
  const remainder = round2(Math.max(0, safeTarget - achievableWeight));

  return {
    platesPerSide,
    orderedPlatesPerSide,
    totalPlateWeightPerSide,
    achievableWeight,
    remainder,
    isUnderBarWeight: false,
    barWeight: safeBar,
    targetWeight: safeTarget,
    unit,
  };
}

/**
 * Detects Weight, Estimated 1RM, and Set Volume PRs against historical completed working sets.
 * Warm-up sets (`WARMUP`) are strictly ignored as both candidates and historical baselines.
 */
export function detectPersonalRecords(
  candidate: SetPerformance,
  historicalSets: SetPerformance[]
): PRResult {
  if (
    candidate.setType === "WARMUP" ||
    candidate.completed === false ||
    candidate.weightKg <= 0 ||
    candidate.reps <= 0
  ) {
    return {
      isWeightPR: false,
      is1RMPR: false,
      isVolumePR: false,
      isAnyPR: false,
      estimated1RM: null,
      setVolume: 0,
      reasons: [],
    };
  }

  const candidate1RM = calculateEpley1RM(candidate.weightKg, candidate.reps);
  const candidateVolume = round2(candidate.weightKg * candidate.reps);

  const workingHistory = historicalSets.filter(
    (s) => s.setType !== "WARMUP" && s.completed !== false && s.weightKg > 0 && s.reps > 0
  );

  // First working set establishes the baseline without firing false-positive PR badges.
  if (workingHistory.length === 0) {
    return {
      isWeightPR: false,
      is1RMPR: false,
      isVolumePR: false,
      isAnyPR: false,
      estimated1RM: candidate1RM,
      setVolume: candidateVolume,
      reasons: [],
    };
  }

  let maxWeight = 0;
  let max1RM = 0;
  let maxVolume = 0;

  for (const prev of workingHistory) {
    if (prev.weightKg > maxWeight) maxWeight = prev.weightKg;
    const prev1RM = calculateEpley1RM(prev.weightKg, prev.reps);
    if (prev1RM > max1RM) max1RM = prev1RM;
    const prevVolume = round2(prev.weightKg * prev.reps);
    if (prevVolume > maxVolume) maxVolume = prevVolume;
  }

  const EPSILON = 1e-6;
  const isWeightPR = candidate.weightKg > maxWeight + EPSILON;
  const is1RMPR = candidate1RM > max1RM + EPSILON;
  const isVolumePR = candidateVolume > maxVolume + EPSILON;

  const reasons: Array<"WEIGHT" | "1RM" | "VOLUME"> = [];
  if (isWeightPR) reasons.push("WEIGHT");
  if (is1RMPR) reasons.push("1RM");
  if (isVolumePR) reasons.push("VOLUME");

  return {
    isWeightPR,
    is1RMPR,
    isVolumePR,
    isAnyPR: reasons.length > 0,
    estimated1RM: candidate1RM,
    setVolume: candidateVolume,
    reasons,
  };
}
