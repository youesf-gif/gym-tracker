import { describe, expect, it } from "vitest";
import {
  calculateBarbellPlates,
  calculateEpley1RM,
  calculateSessionVolumeKg,
  calculateSetMetrics,
  detectPersonalRecords,
  type SetPerformance,
} from "../fitness";

describe("calculateEpley1RM", () => {
  it("returns exact weight for 1 rep", () => {
    expect(calculateEpley1RM(100, 1)).toBe(100);
    expect(calculateEpley1RM(82.5, 1)).toBe(82.5);
  });

  it("computes standard Epley 1RM for multi-rep sets", () => {
    // 100 * (1 + 10/30) = 133.33
    expect(calculateEpley1RM(100, 10)).toBe(133.33);
    // 80 * (1 + 8/30) = 101.33
    expect(calculateEpley1RM(80, 8)).toBe(101.33);
  });

  it("returns 0 for zero or negative weight/reps", () => {
    expect(calculateEpley1RM(0, 8)).toBe(0);
    expect(calculateEpley1RM(80, 0)).toBe(0);
    expect(calculateEpley1RM(-50, 5)).toBe(0);
  });
});

describe("calculateSetMetrics", () => {
  it("excludes WARMUP sets from 1RM and volume", () => {
    expect(calculateSetMetrics(100, 5, "WARMUP")).toEqual({
      estimated1RM: null,
      volumeKg: 0,
      countsForStats: false,
    });
  });

  it("includes NORMAL, DROP, and FAILURE sets", () => {
    expect(calculateSetMetrics(80, 10, "NORMAL")).toEqual({
      estimated1RM: 106.67,
      volumeKg: 800,
      countsForStats: true,
    });
    expect(calculateSetMetrics(60, 12, "DROP")).toEqual({
      estimated1RM: 84,
      volumeKg: 720,
      countsForStats: true,
    });
    expect(calculateSetMetrics(80, 9, "FAILURE")).toEqual({
      estimated1RM: 104,
      volumeKg: 720,
      countsForStats: true,
    });
  });
});

describe("calculateSessionVolumeKg", () => {
  it("sums only completed non-warmup sets", () => {
    const sets: SetPerformance[] = [
      { weightKg: 60, reps: 10, setType: "WARMUP", completed: true },
      { weightKg: 80, reps: 8, setType: "NORMAL", completed: true },
      { weightKg: 80, reps: 8, setType: "FAILURE", completed: true },
      { weightKg: 60, reps: 10, setType: "DROP", completed: true },
      { weightKg: 100, reps: 10, setType: "NORMAL", completed: false },
    ];
    // 640 + 640 + 600 = 1880
    expect(calculateSessionVolumeKg(sets)).toBe(1880);
  });
});

describe("calculateBarbellPlates", () => {
  it("calculates standard kg plates per side (100 kg on 20 kg bar)", () => {
    const result = calculateBarbellPlates(100, 20, "kg");
    expect(result.platesPerSide).toEqual([
      { weight: 25, count: 1 },
      { weight: 15, count: 1 },
    ]);
    expect(result.orderedPlatesPerSide).toEqual([25, 15]);
    expect(result.totalPlateWeightPerSide).toBe(40);
    expect(result.achievableWeight).toBe(100);
    expect(result.remainder).toBe(0);
    expect(result.isUnderBarWeight).toBe(false);
  });

  it("calculates fractional kg plates (82.5 kg on 20 kg bar)", () => {
    const result = calculateBarbellPlates(82.5, 20, "kg");
    expect(result.platesPerSide).toEqual([
      { weight: 25, count: 1 },
      { weight: 5, count: 1 },
      { weight: 1.25, count: 1 },
    ]);
    expect(result.achievableWeight).toBe(82.5);
    expect(result.remainder).toBe(0);
  });

  it("calculates standard lbs plates (225 lbs on 45 lbs bar)", () => {
    const result = calculateBarbellPlates(225, 45, "lbs");
    expect(result.platesPerSide).toEqual([{ weight: 45, count: 2 }]);
    expect(result.orderedPlatesPerSide).toEqual([45, 45]);
    expect(result.achievableWeight).toBe(225);
    expect(result.remainder).toBe(0);
  });

  it("handles target equal to bar weight and target under bar weight", () => {
    const exactBar = calculateBarbellPlates(20, 20, "kg");
    expect(exactBar.platesPerSide).toEqual([]);
    expect(exactBar.achievableWeight).toBe(20);
    expect(exactBar.isUnderBarWeight).toBe(false);

    const underBar = calculateBarbellPlates(15, 20, "kg");
    expect(underBar.platesPerSide).toEqual([]);
    expect(underBar.achievableWeight).toBe(20);
    expect(underBar.isUnderBarWeight).toBe(true);
  });

  it("reports non-exact remainder when target cannot be matched with standard plates", () => {
    // 81 kg on 20 kg bar -> 30.5 kg per side -> 25 + 5 = 30 kg per side -> 80 kg achievable, 1 kg remainder
    const result = calculateBarbellPlates(81, 20, "kg");
    expect(result.platesPerSide).toEqual([
      { weight: 25, count: 1 },
      { weight: 5, count: 1 },
    ]);
    expect(result.achievableWeight).toBe(80);
    expect(result.remainder).toBe(1);
  });

  it("supports custom bar weights such as 10 kg EZ-Bar", () => {
    const result = calculateBarbellPlates(35, 10, "kg");
    expect(result.platesPerSide).toEqual([
      { weight: 10, count: 1 },
      { weight: 2.5, count: 1 },
    ]);
    expect(result.achievableWeight).toBe(35);
    expect(result.remainder).toBe(0);
  });
});

describe("detectPersonalRecords", () => {
  const history: SetPerformance[] = [
    { weightKg: 80, reps: 8, setType: "NORMAL", completed: true }, // 1RM 101.33, Vol 640
    { weightKg: 85, reps: 5, setType: "NORMAL", completed: true }, // 1RM 99.17, Vol 425
  ];

  it("establishes baseline without PRs when history is empty", () => {
    const result = detectPersonalRecords(
      { weightKg: 80, reps: 8, setType: "NORMAL", completed: true },
      []
    );
    expect(result.isAnyPR).toBe(false);
    expect(result.isWeightPR).toBe(false);
    expect(result.is1RMPR).toBe(false);
    expect(result.isVolumePR).toBe(false);
    expect(result.estimated1RM).toBe(101.33);
  });

  it("detects Weight PR only when weight increases at lower reps/volume", () => {
    // 90 x 3 -> 1RM 99.0, Vol 270 -> only Weight PR
    const result = detectPersonalRecords(
      { weightKg: 90, reps: 3, setType: "NORMAL", completed: true },
      history
    );
    expect(result.isWeightPR).toBe(true);
    expect(result.is1RMPR).toBe(false);
    expect(result.isVolumePR).toBe(false);
    expect(result.reasons).toEqual(["WEIGHT"]);
  });

  it("detects 1RM and Volume PR without Weight PR", () => {
    // 80 x 10 -> 1RM 106.67, Vol 800
    const result = detectPersonalRecords(
      { weightKg: 80, reps: 10, setType: "NORMAL", completed: true },
      history
    );
    expect(result.isWeightPR).toBe(false);
    expect(result.is1RMPR).toBe(true);
    expect(result.isVolumePR).toBe(true);
    expect(result.reasons).toEqual(["1RM", "VOLUME"]);
  });

  it("detects all three PRs simultaneously", () => {
    // 90 x 8 -> 1RM 114, Vol 720
    const result = detectPersonalRecords(
      { weightKg: 90, reps: 8, setType: "NORMAL", completed: true },
      history
    );
    expect(result.isWeightPR).toBe(true);
    expect(result.is1RMPR).toBe(true);
    expect(result.isVolumePR).toBe(true);
    expect(result.isAnyPR).toBe(true);
    expect(result.reasons).toEqual(["WEIGHT", "1RM", "VOLUME"]);
  });

  it("does not trigger PR on exact tie", () => {
    const result = detectPersonalRecords(
      { weightKg: 80, reps: 8, setType: "NORMAL", completed: true },
      history
    );
    expect(result.isAnyPR).toBe(false);
  });

  it("strictly ignores WARMUP sets even with massive weight", () => {
    const result = detectPersonalRecords(
      { weightKg: 200, reps: 20, setType: "WARMUP", completed: true },
      history
    );
    expect(result.isWeightPR).toBe(false);
    expect(result.is1RMPR).toBe(false);
    expect(result.isVolumePR).toBe(false);
    expect(result.isAnyPR).toBe(false);
    expect(result.estimated1RM).toBeNull();
    expect(result.setVolume).toBe(0);
  });

  it("ignores historical WARMUP sets when computing baseline", () => {
    const historyWithHeavyWarmup: SetPerformance[] = [
      { weightKg: 140, reps: 10, setType: "WARMUP", completed: true },
      { weightKg: 80, reps: 8, setType: "NORMAL", completed: true },
    ];
    const result = detectPersonalRecords(
      { weightKg: 82.5, reps: 8, setType: "NORMAL", completed: true },
      historyWithHeavyWarmup
    );
    expect(result.isWeightPR).toBe(true);
    expect(result.is1RMPR).toBe(true);
    expect(result.isVolumePR).toBe(true);
  });

  it("allows DROP and FAILURE sets to earn PRs", () => {
    const dropPR = detectPersonalRecords(
      { weightKg: 82.5, reps: 9, setType: "DROP", completed: true },
      history
    );
    expect(dropPR.is1RMPR).toBe(true);
    expect(dropPR.isVolumePR).toBe(true);

    const failurePR = detectPersonalRecords(
      { weightKg: 87.5, reps: 8, setType: "FAILURE", completed: true },
      history
    );
    expect(failurePR.isWeightPR).toBe(true);
    expect(failurePR.is1RMPR).toBe(true);
    expect(failurePR.isVolumePR).toBe(true);
  });
});
