export type WeightUnit = "kg" | "lbs";

export const KG_TO_LBS = 2.20462262185;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

export function kgToDisplay(weightKg: number, unit: WeightUnit): number {
  if (!Number.isFinite(weightKg)) return 0;
  if (unit === "kg") {
    return round2(weightKg);
  }
  return roundHalf(weightKg * KG_TO_LBS);
}

export function displayToKg(value: number, unit: WeightUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  if (unit === "kg") {
    return round2(value);
  }
  return round2(value / KG_TO_LBS);
}

export function formatNumberClean(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = round2(value);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function formatWeight(weightKg: number, unit: WeightUnit): string {
  return formatNumberClean(kgToDisplay(weightKg, unit));
}

export function formatVolume(volumeKg: number, unit: WeightUnit): string {
  if (!Number.isFinite(volumeKg)) return `0 ${unit}`;
  const converted = unit === "kg" ? volumeKg : volumeKg * KG_TO_LBS;
  const rounded = Math.round(converted);
  return `${rounded.toLocaleString("en-US")} ${unit}`;
}

export function formatSignedVolumeDelta(deltaKg: number, unit: WeightUnit): string {
  const converted = unit === "kg" ? deltaKg : deltaKg * KG_TO_LBS;
  const rounded = Math.round(converted);
  const sign = rounded > 0 ? "+" : rounded < 0 ? "-" : "";
  return `${sign}${Math.abs(rounded).toLocaleString("en-US")} ${unit}`;
}

export function stepWeightKg(
  currentWeightKg: number,
  deltaInDisplayUnit: number,
  unit: WeightUnit
): number {
  const currentDisplay = kgToDisplay(currentWeightKg, unit);
  const nextDisplay = Math.max(0, round2(currentDisplay + deltaInDisplayUnit));
  return Math.min(2000, displayToKg(nextDisplay, unit));
}
