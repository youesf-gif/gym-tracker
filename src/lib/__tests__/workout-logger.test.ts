import { describe, expect, it } from "vitest";
import { stepWeightKg } from "../units";
import {
  computeExerciseSetDisplay,
  formatStepperSetLabel,
  parseRepsDraft,
  parseWeightDraftToKg,
  resolveNewSetDefaults,
  sanitizeRepsDraft,
  sanitizeWeightDraft,
  type LoggerSetLike,
  type PrevSetLike,
} from "../workout-logger";

const makeSet = (
  id: string,
  setNumber: number,
  setType: LoggerSetLike["setType"],
  weightKg: number,
  reps: number
): LoggerSetLike => ({
  id,
  setNumber,
  setType,
  weightKg,
  reps,
});

describe("computeExerciseSetDisplay", () => {
  const prevSets: PrevSetLike[] = [
    { setNumber: 1, weightKg: 67.5, reps: 10, setType: "NORMAL" },
    { setNumber: 2, weightKg: 67.5, reps: 10, setType: "NORMAL" },
    { setNumber: 3, weightKg: 67.5, reps: 9, setType: "NORMAL" },
  ];

  it("numbers working sets sequentially and aligns PREVIOUS 1:1 when all sets are NORMAL", () => {
    const sets = [
      makeSet("s1", 1, "NORMAL", 67.5, 10),
      makeSet("s2", 2, "NORMAL", 67.5, 10),
      makeSet("s3", 3, "NORMAL", 67.5, 9),
    ];

    const display = computeExerciseSetDisplay(sets, prevSets);
    expect(display.map((d) => d.badgeLabel)).toEqual(["1", "2", "3"]);
    expect(display.map((d) => d.workingSetNumber)).toEqual([1, 2, 3]);
    expect(display[0].previous).toEqual(prevSets[0]);
    expect(display[1].previous).toEqual(prevSets[1]);
    expect(display[2].previous).toEqual(prevSets[2]);
  });

  it("does not shift working set numbers or PREVIOUS matching when Set 1 is WARMUP", () => {
    const sets = [
      makeSet("s1", 1, "WARMUP", 42.5, 8),
      makeSet("s2", 2, "NORMAL", 67.5, 10),
      makeSet("s3", 3, "NORMAL", 67.5, 10),
      makeSet("s4", 4, "NORMAL", 67.5, 9),
    ];

    const display = computeExerciseSetDisplay(sets, prevSets);
    expect(display.map((d) => d.badgeLabel)).toEqual(["W", "1", "2", "3"]);
    expect(display.map((d) => d.workingSetNumber)).toEqual([null, 1, 2, 3]);
    expect(display[0].previous).toBeNull();
    expect(display[1].previous).toEqual(prevSets[0]);
    expect(display[2].previous).toEqual(prevSets[1]);
    expect(display[3].previous).toEqual(prevSets[2]);
  });

  it("handles multiple WARMUP sets, DROP, FAILURE, and extra working sets cleanly", () => {
    const sets = [
      makeSet("s1", 1, "WARMUP", 30, 10),
      makeSet("s2", 2, "WARMUP", 45, 6),
      makeSet("s3", 3, "NORMAL", 67.5, 10),
      makeSet("s4", 4, "DROP", 55, 10),
      makeSet("s5", 5, "FAILURE", 67.5, 8),
      makeSet("s6", 6, "NORMAL", 67.5, 8),
    ];

    const display = computeExerciseSetDisplay(sets, prevSets);
    expect(display.map((d) => d.badgeLabel)).toEqual([
      "W",
      "W",
      "1",
      "D",
      "F",
      "4",
    ]);
    expect(display.map((d) => d.workingSetNumber)).toEqual([
      null,
      null,
      1,
      2,
      3,
      4,
    ]);
    expect(display[0].warmupNumber).toBe(1);
    expect(display[1].warmupNumber).toBe(2);
    expect(display[2].previous).toEqual(prevSets[0]);
    expect(display[3].previous).toEqual(prevSets[1]);
    expect(display[4].previous).toEqual(prevSets[2]);
    expect(display[5].previous).toBeNull();
  });
});

describe("formatStepperSetLabel", () => {
  it("formats labels for Normal, Warm-up, Drop Set, and Failure", () => {
    expect(formatStepperSetLabel("NORMAL", 1, null)).toBe("SET 1");
    expect(formatStepperSetLabel("WARMUP", null, 1)).toBe("W · Warm-up");
    expect(formatStepperSetLabel("WARMUP", null, 2)).toBe("W2 · Warm-up");
    expect(formatStepperSetLabel("DROP", 3, null)).toBe("SET 3 · Drop Set");
    expect(formatStepperSetLabel("FAILURE", 4, null)).toBe("SET 4 · Failure");
  });
});

describe("resolveNewSetDefaults", () => {
  const prevSets: PrevSetLike[] = [
    { setNumber: 1, weightKg: 67.5, reps: 10, setType: "NORMAL" },
    { setNumber: 2, weightKg: 67.5, reps: 9, setType: "NORMAL" },
  ];

  it("always returns NORMAL and inherits the last valid working set", () => {
    const sets = [
      makeSet("s1", 1, "WARMUP", 40, 8),
      makeSet("s2", 2, "NORMAL", 67.5, 10),
      makeSet("s3", 3, "FAILURE", 70, 9),
    ];

    expect(resolveNewSetDefaults(sets, prevSets)).toEqual({
      setType: "NORMAL",
      weightKg: 70,
      reps: 9,
    });
  });

  it("skips trailing WARMUP or zeroed sets to find the last valid working set", () => {
    const sets = [
      makeSet("s1", 1, "NORMAL", 67.5, 10),
      makeSet("s2", 2, "WARMUP", 30, 12),
    ];

    expect(resolveNewSetDefaults(sets, prevSets)).toEqual({
      setType: "NORMAL",
      weightKg: 67.5,
      reps: 10,
    });
  });

  it("falls back to previous session working sets or 0 when no sets are populated", () => {
    const emptySets = [makeSet("s1", 1, "NORMAL", 0, 0)];
    expect(resolveNewSetDefaults(emptySets, prevSets)).toEqual({
      setType: "NORMAL",
      weightKg: 67.5,
      reps: 9,
    });
    expect(resolveNewSetDefaults([], [])).toEqual({
      setType: "NORMAL",
      weightKg: 0,
      reps: 0,
    });
  });
});

describe("weight and reps draft validation & stepper math", () => {
  it("accepts valid decimal drafts like 67. and 67.5 and rejects malformed ones", () => {
    expect(sanitizeWeightDraft("")).toBe(true);
    expect(sanitizeWeightDraft("67")).toBe(true);
    expect(sanitizeWeightDraft("67.")).toBe(true);
    expect(sanitizeWeightDraft("67.5")).toBe(true);
    expect(sanitizeWeightDraft("67.25")).toBe(true);

    expect(sanitizeWeightDraft("67.5.2")).toBe(false);
    expect(sanitizeWeightDraft("67.123")).toBe(false);
    expect(sanitizeWeightDraft("-5")).toBe(false);
    expect(sanitizeWeightDraft("67e2")).toBe(false);

    expect(parseWeightDraftToKg("67.5", "kg")).toBe(67.5);
    expect(parseWeightDraftToKg("67.", "kg")).toBe(67);
    expect(parseWeightDraftToKg("", "kg")).toBe(0);
    expect(parseWeightDraftToKg("2500", "kg")).toBeNull();
  });

  it("validates and clamps reps drafts", () => {
    expect(sanitizeRepsDraft("12")).toBe(true);
    expect(sanitizeRepsDraft("12.5")).toBe(false);
    expect(parseRepsDraft("12")).toBe(12);
    expect(parseRepsDraft("999")).toBe(500);
    expect(parseRepsDraft("")).toBe(0);
  });

  it("steps decimal weights cleanly with +2.5 and -2.5 without corruption", () => {
    let w = 67.5;
    w = stepWeightKg(w, 2.5, "kg");
    expect(w).toBe(70);
    w = stepWeightKg(w, 2.5, "kg");
    expect(w).toBe(72.5);
    w = stepWeightKg(w, -2.5, "kg");
    expect(w).toBe(70);
    w = stepWeightKg(w, -2.5, "kg");
    expect(w).toBe(67.5);
  });
});
