import { PrismaClient } from "@prisma/client";
import {
  calculateEpley1RM,
  calculateSessionVolumeKg,
  detectPersonalRecords,
  type SetPerformance,
  type SetType,
} from "../src/lib/fitness";

const prisma = new PrismaClient();

interface ExerciseSeed {
  slug: string;
  name: string;
  muscleGroup: string;
  equipment: string;
}

const EXERCISES: ExerciseSeed[] = [
  // Chest (5)
  { slug: "bench-press", name: "Bench Press", muscleGroup: "Chest", equipment: "Barbell" },
  { slug: "incline-dumbbell-press", name: "Incline Dumbbell Press", muscleGroup: "Chest", equipment: "Dumbbell" },
  { slug: "cable-chest-fly", name: "Cable Chest Fly", muscleGroup: "Chest", equipment: "Cable" },
  { slug: "machine-chest-press", name: "Machine Chest Press", muscleGroup: "Chest", equipment: "Machine" },
  { slug: "weighted-dip", name: "Weighted Dip", muscleGroup: "Chest", equipment: "Bodyweight" },

  // Back (6)
  { slug: "lat-pulldown", name: "Lat Pulldown", muscleGroup: "Back", equipment: "Cable" },
  { slug: "barbell-row", name: "Barbell Row", muscleGroup: "Back", equipment: "Barbell" },
  { slug: "seated-cable-row", name: "Seated Cable Row", muscleGroup: "Back", equipment: "Cable" },
  { slug: "chest-supported-row", name: "Chest-Supported Row", muscleGroup: "Back", equipment: "Machine" },
  { slug: "pull-up", name: "Pull-Up", muscleGroup: "Back", equipment: "Bodyweight" },
  { slug: "face-pull", name: "Face Pull", muscleGroup: "Back", equipment: "Cable" },

  // Quads (5)
  { slug: "barbell-back-squat", name: "Barbell Back Squat", muscleGroup: "Quads", equipment: "Barbell" },
  { slug: "leg-extension", name: "Leg Extension", muscleGroup: "Quads", equipment: "Machine" },
  { slug: "leg-press", name: "Leg Press", muscleGroup: "Quads", equipment: "Machine" },
  { slug: "bulgarian-split-squat", name: "Bulgarian Split Squat", muscleGroup: "Quads", equipment: "Dumbbell" },
  { slug: "hack-squat", name: "Hack Squat", muscleGroup: "Quads", equipment: "Machine" },

  // Hamstrings/Glutes (5)
  { slug: "seated-leg-curl", name: "Seated Leg Curl", muscleGroup: "Hamstrings/Glutes", equipment: "Machine" },
  { slug: "hip-thrust", name: "Hip Thrust", muscleGroup: "Hamstrings/Glutes", equipment: "Barbell" },
  { slug: "romanian-deadlift", name: "Romanian Deadlift", muscleGroup: "Hamstrings/Glutes", equipment: "Barbell" },
  { slug: "lying-leg-curl", name: "Lying Leg Curl", muscleGroup: "Hamstrings/Glutes", equipment: "Machine" },
  { slug: "glute-cable-kickback", name: "Glute Cable Kickback", muscleGroup: "Hamstrings/Glutes", equipment: "Cable" },

  // Shoulders (5)
  { slug: "seated-dumbbell-lateral-raises", name: "Seated Dumbbell Lateral Raises", muscleGroup: "Shoulders", equipment: "Dumbbell" },
  { slug: "overhead-barbell-press", name: "Overhead Barbell Press", muscleGroup: "Shoulders", equipment: "Barbell" },
  { slug: "dumbbell-shoulder-press", name: "Dumbbell Shoulder Press", muscleGroup: "Shoulders", equipment: "Dumbbell" },
  { slug: "cable-lateral-raise", name: "Cable Lateral Raise", muscleGroup: "Shoulders", equipment: "Cable" },
  { slug: "reverse-pec-deck", name: "Reverse Pec Deck", muscleGroup: "Shoulders", equipment: "Machine" },

  // Arms (5)
  { slug: "ez-bar-curl", name: "EZ-Bar Curl", muscleGroup: "Arms", equipment: "EZ-Bar" },
  { slug: "hammer-curl", name: "Hammer Curl", muscleGroup: "Arms", equipment: "Dumbbell" },
  { slug: "incline-dumbbell-curl", name: "Incline Dumbbell Curl", muscleGroup: "Arms", equipment: "Dumbbell" },
  { slug: "rope-triceps-pushdown", name: "Rope Triceps Pushdown", muscleGroup: "Arms", equipment: "Cable" },
  { slug: "overhead-cable-triceps-extension", name: "Overhead Cable Triceps Extension", muscleGroup: "Arms", equipment: "Cable" },

  // Core (4)
  { slug: "lying-leg-raises", name: "Lying Leg Raises", muscleGroup: "Core", equipment: "Bodyweight" },
  { slug: "cable-crunch", name: "Cable Crunch", muscleGroup: "Core", equipment: "Cable" },
  { slug: "hanging-knee-raise", name: "Hanging Knee Raise", muscleGroup: "Core", equipment: "Bodyweight" },
  { slug: "ab-wheel-rollout", name: "Ab Wheel Rollout", muscleGroup: "Core", equipment: "Bodyweight" },
];

interface RoutineExerciseConfig {
  slug: string;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  pinnedNote: string;
  progression: Array<{
    warmup?: Array<{ w: number; r: number }>;
    working: Array<{ w: number; r: number; type?: SetType }>;
  }>;
}

interface RoutineSeed {
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  dayOffsetInWeek: number;
  exercises: RoutineExerciseConfig[];
}

const ROUTINES: RoutineSeed[] = [
  {
    slug: "upper-a",
    name: "Upper A",
    description: "Horizontal push & vertical pull strength emphasis",
    sortOrder: 1,
    dayOffsetInWeek: 0,
    exercises: [
      {
        slug: "bench-press",
        targetSets: 3,
        targetReps: "6-8",
        restSeconds: 150,
        pinnedNote: "Arch set, pinkies on ring, 1s pause at chest",
        progression: [
          { warmup: [{ w: 40, r: 10 }, { w: 60, r: 5 }], working: [{ w: 72.5, r: 8 }, { w: 72.5, r: 8 }, { w: 72.5, r: 7 }] },
          { warmup: [{ w: 40, r: 10 }, { w: 60, r: 5 }], working: [{ w: 75, r: 8 }, { w: 75, r: 7 }, { w: 75, r: 7 }] },
          { warmup: [{ w: 40, r: 10 }, { w: 60, r: 5 }], working: [{ w: 75, r: 8 }, { w: 75, r: 8 }, { w: 75, r: 8, type: "FAILURE" }] },
          { warmup: [{ w: 45, r: 8 }, { w: 65, r: 5 }], working: [{ w: 77.5, r: 8 }, { w: 77.5, r: 8 }, { w: 77.5, r: 7 }] },
          { warmup: [{ w: 45, r: 8 }, { w: 65, r: 5 }], working: [{ w: 80, r: 8 }, { w: 80, r: 8 }, { w: 80, r: 7 }] },
          { warmup: [{ w: 50, r: 8 }, { w: 67.5, r: 5 }], working: [{ w: 82.5, r: 8 }, { w: 82.5, r: 8 }, { w: 82.5, r: 8, type: "FAILURE" }] },
        ],
      },
      {
        slug: "lat-pulldown",
        targetSets: 3,
        targetReps: "8-10",
        restSeconds: 90,
        pinnedNote: "Thigh pad notch 4, drive elbows to hips, full stretch",
        progression: [
          { warmup: [{ w: 35, r: 10 }], working: [{ w: 55, r: 10 }, { w: 55, r: 9 }, { w: 55, r: 9 }] },
          { warmup: [{ w: 35, r: 10 }], working: [{ w: 57.5, r: 10 }, { w: 57.5, r: 9 }, { w: 57.5, r: 9 }] },
          { warmup: [{ w: 40, r: 8 }], working: [{ w: 60, r: 10 }, { w: 60, r: 10 }, { w: 60, r: 9 }] },
          { warmup: [{ w: 40, r: 8 }], working: [{ w: 62.5, r: 10 }, { w: 62.5, r: 9 }, { w: 62.5, r: 9 }] },
          { warmup: [{ w: 40, r: 8 }], working: [{ w: 65, r: 10 }, { w: 65, r: 9 }, { w: 50, r: 10, type: "DROP" }] },
          { warmup: [{ w: 42.5, r: 8 }], working: [{ w: 67.5, r: 10 }, { w: 67.5, r: 10 }, { w: 67.5, r: 9 }] },
        ],
      },
      {
        slug: "seated-cable-row",
        targetSets: 3,
        targetReps: "10-12",
        restSeconds: 90,
        pinnedNote: "Neutral V-grip, chest tall, 1s squeeze at sternum",
        progression: [
          { working: [{ w: 50, r: 12 }, { w: 50, r: 11 }, { w: 50, r: 10 }] },
          { working: [{ w: 52.5, r: 12 }, { w: 52.5, r: 11 }, { w: 52.5, r: 11 }] },
          { working: [{ w: 55, r: 12 }, { w: 55, r: 11 }, { w: 55, r: 10 }] },
          { working: [{ w: 57.5, r: 12 }, { w: 57.5, r: 11 }, { w: 57.5, r: 11 }] },
          { working: [{ w: 60, r: 12 }, { w: 60, r: 11 }, { w: 60, r: 11 }] },
          { working: [{ w: 62.5, r: 12 }, { w: 62.5, r: 12 }, { w: 62.5, r: 11 }] },
        ],
      },
      {
        slug: "seated-dumbbell-lateral-raises",
        targetSets: 3,
        targetReps: "12-15",
        restSeconds: 60,
        pinnedNote: "Bench upright 85 deg, slight forward lean, lead with elbows",
        progression: [
          { working: [{ w: 8, r: 14 }, { w: 8, r: 13 }, { w: 8, r: 12 }] },
          { working: [{ w: 8, r: 15 }, { w: 8, r: 14 }, { w: 8, r: 14 }] },
          { working: [{ w: 10, r: 13 }, { w: 10, r: 12 }, { w: 10, r: 12 }] },
          { working: [{ w: 10, r: 14 }, { w: 10, r: 14 }, { w: 10, r: 13 }] },
          { working: [{ w: 10, r: 15 }, { w: 10, r: 15 }, { w: 10, r: 14, type: "FAILURE" }] },
          { working: [{ w: 12, r: 13 }, { w: 12, r: 12 }, { w: 12, r: 12 }] },
        ],
      },
      {
        slug: "ez-bar-curl",
        targetSets: 3,
        targetReps: "10-12",
        restSeconds: 60,
        pinnedNote: "Elbows pinned to ribs, 2s eccentric, zero hip swing",
        progression: [
          { working: [{ w: 25, r: 12 }, { w: 25, r: 11 }, { w: 25, r: 10 }] },
          { working: [{ w: 27.5, r: 11 }, { w: 27.5, r: 10 }, { w: 27.5, r: 10 }] },
          { working: [{ w: 27.5, r: 12 }, { w: 27.5, r: 12 }, { w: 27.5, r: 11 }] },
          { working: [{ w: 30, r: 11 }, { w: 30, r: 11 }, { w: 30, r: 10 }] },
          { working: [{ w: 30, r: 12 }, { w: 30, r: 12 }, { w: 30, r: 11 }] },
          { working: [{ w: 32.5, r: 12 }, { w: 32.5, r: 11 }, { w: 32.5, r: 11, type: "FAILURE" }] },
        ],
      },
    ],
  },
  {
    slug: "lower-a",
    name: "Lower A",
    description: "Quad-dominant squat & posterior chain balance",
    sortOrder: 2,
    dayOffsetInWeek: 1,
    exercises: [
      {
        slug: "barbell-back-squat",
        targetSets: 3,
        targetReps: "6-8",
        restSeconds: 180,
        pinnedNote: "Rack pin 11, heels elevated, brace hard before descent",
        progression: [
          { warmup: [{ w: 60, r: 8 }, { w: 80, r: 4 }], working: [{ w: 95, r: 8 }, { w: 95, r: 7 }, { w: 95, r: 7 }] },
          { warmup: [{ w: 60, r: 8 }, { w: 80, r: 4 }], working: [{ w: 97.5, r: 8 }, { w: 97.5, r: 8 }, { w: 97.5, r: 7 }] },
          { warmup: [{ w: 60, r: 8 }, { w: 85, r: 4 }], working: [{ w: 100, r: 8 }, { w: 100, r: 7 }, { w: 100, r: 7 }] },
          { warmup: [{ w: 60, r: 8 }, { w: 85, r: 4 }], working: [{ w: 102.5, r: 8 }, { w: 102.5, r: 8 }, { w: 102.5, r: 7 }] },
          { warmup: [{ w: 65, r: 6 }, { w: 90, r: 4 }], working: [{ w: 105, r: 8 }, { w: 105, r: 8 }, { w: 105, r: 8 }] },
          { warmup: [{ w: 65, r: 6 }, { w: 90, r: 4 }], working: [{ w: 110, r: 7 }, { w: 110, r: 7 }, { w: 110, r: 6 }] },
        ],
      },
      {
        slug: "seated-leg-curl",
        targetSets: 3,
        targetReps: "10-12",
        restSeconds: 90,
        pinnedNote: "Seat back 3, ankle pad 2, pull toes up and pause at bottom",
        progression: [
          { working: [{ w: 45, r: 12 }, { w: 45, r: 11 }, { w: 45, r: 11 }] },
          { working: [{ w: 47.5, r: 12 }, { w: 47.5, r: 11 }, { w: 47.5, r: 10 }] },
          { working: [{ w: 50, r: 12 }, { w: 50, r: 12 }, { w: 50, r: 11 }] },
          { working: [{ w: 52.5, r: 12 }, { w: 52.5, r: 11 }, { w: 52.5, r: 11 }] },
          { working: [{ w: 55, r: 12 }, { w: 55, r: 12 }, { w: 55, r: 11 }] },
          { working: [{ w: 57.5, r: 12 }, { w: 57.5, r: 12 }, { w: 57.5, r: 11 }] },
        ],
      },
      {
        slug: "leg-extension",
        targetSets: 3,
        targetReps: "12-15",
        restSeconds: 75,
        pinnedNote: "Seat depth 4, shin pad low, 1s squeeze at top",
        progression: [
          { working: [{ w: 50, r: 14 }, { w: 50, r: 13 }, { w: 50, r: 12 }] },
          { working: [{ w: 52.5, r: 14 }, { w: 52.5, r: 13 }, { w: 52.5, r: 13 }] },
          { working: [{ w: 55, r: 14 }, { w: 55, r: 14 }, { w: 55, r: 13 }] },
          { working: [{ w: 57.5, r: 14 }, { w: 57.5, r: 13 }, { w: 57.5, r: 13 }] },
          { working: [{ w: 60, r: 14 }, { w: 60, r: 14 }, { w: 45, r: 12, type: "DROP" }] },
          { working: [{ w: 62.5, r: 14 }, { w: 62.5, r: 14 }, { w: 62.5, r: 13, type: "FAILURE" }] },
        ],
      },
      {
        slug: "hip-thrust",
        targetSets: 3,
        targetReps: "8-10",
        restSeconds: 120,
        pinnedNote: "Chin tucked, shins vertical at top, 1s glute lockout",
        progression: [
          { warmup: [{ w: 60, r: 8 }], working: [{ w: 100, r: 10 }, { w: 100, r: 10 }, { w: 100, r: 9 }] },
          { warmup: [{ w: 60, r: 8 }], working: [{ w: 105, r: 10 }, { w: 105, r: 10 }, { w: 105, r: 9 }] },
          { warmup: [{ w: 70, r: 8 }], working: [{ w: 110, r: 10 }, { w: 110, r: 9 }, { w: 110, r: 9 }] },
          { warmup: [{ w: 70, r: 8 }], working: [{ w: 115, r: 10 }, { w: 115, r: 10 }, { w: 115, r: 9 }] },
          { warmup: [{ w: 80, r: 8 }], working: [{ w: 120, r: 10 }, { w: 120, r: 10 }, { w: 120, r: 10 }] },
          { warmup: [{ w: 80, r: 8 }], working: [{ w: 125, r: 10 }, { w: 125, r: 10 }, { w: 125, r: 9 }] },
        ],
      },
      {
        slug: "lying-leg-raises",
        targetSets: 3,
        targetReps: "12-15",
        restSeconds: 60,
        pinnedNote: "Press lower back into bench, control descent to 10cm",
        progression: [
          { working: [{ w: 2.5, r: 14 }, { w: 2.5, r: 13 }, { w: 2.5, r: 12 }] },
          { working: [{ w: 2.5, r: 15 }, { w: 2.5, r: 14 }, { w: 2.5, r: 13 }] },
          { working: [{ w: 4, r: 13 }, { w: 4, r: 12 }, { w: 4, r: 12 }] },
          { working: [{ w: 4, r: 14 }, { w: 4, r: 13 }, { w: 4, r: 13 }] },
          { working: [{ w: 5, r: 13 }, { w: 5, r: 12 }, { w: 5, r: 12 }] },
          { working: [{ w: 5, r: 15 }, { w: 5, r: 14 }, { w: 5, r: 13 }] },
        ],
      },
    ],
  },
  {
    slug: "upper-b",
    name: "Upper B",
    description: "Vertical push, upper chest & arm hypertrophy",
    sortOrder: 3,
    dayOffsetInWeek: 3,
    exercises: [
      {
        slug: "overhead-barbell-press",
        targetSets: 3,
        targetReps: "6-8",
        restSeconds: 150,
        pinnedNote: "Squeeze glutes, bar clears chin vertically, lock overhead",
        progression: [
          { warmup: [{ w: 30, r: 8 }], working: [{ w: 47.5, r: 8 }, { w: 47.5, r: 7 }, { w: 47.5, r: 7 }] },
          { warmup: [{ w: 30, r: 8 }], working: [{ w: 50, r: 7 }, { w: 50, r: 7 }, { w: 50, r: 6 }] },
          { warmup: [{ w: 32.5, r: 8 }], working: [{ w: 50, r: 8 }, { w: 50, r: 8 }, { w: 50, r: 7 }] },
          { warmup: [{ w: 32.5, r: 8 }], working: [{ w: 52.5, r: 8 }, { w: 52.5, r: 7 }, { w: 52.5, r: 7 }] },
          { warmup: [{ w: 35, r: 6 }], working: [{ w: 55, r: 7 }, { w: 55, r: 7 }, { w: 55, r: 6 }] },
          { warmup: [{ w: 35, r: 6 }], working: [{ w: 55, r: 8 }, { w: 55, r: 8 }, { w: 55, r: 7, type: "FAILURE" }] },
        ],
      },
      {
        slug: "incline-dumbbell-press",
        targetSets: 3,
        targetReps: "8-10",
        restSeconds: 120,
        pinnedNote: "Bench angle 30 deg, deep stretch at bottom, 45 deg elbows",
        progression: [
          { working: [{ w: 26, r: 10 }, { w: 26, r: 9 }, { w: 26, r: 9 }] },
          { working: [{ w: 28, r: 9 }, { w: 28, r: 9 }, { w: 28, r: 8 }] },
          { working: [{ w: 28, r: 10 }, { w: 28, r: 10 }, { w: 28, r: 9 }] },
          { working: [{ w: 30, r: 9 }, { w: 30, r: 9 }, { w: 30, r: 8 }] },
          { working: [{ w: 30, r: 10 }, { w: 30, r: 10 }, { w: 30, r: 9 }] },
          { working: [{ w: 32, r: 10 }, { w: 32, r: 9 }, { w: 32, r: 9 }] },
        ],
      },
      {
        slug: "chest-supported-row",
        targetSets: 3,
        targetReps: "10-12",
        restSeconds: 90,
        pinnedNote: "Chest pad notch 3, protract shoulders fully at bottom",
        progression: [
          { working: [{ w: 45, r: 12 }, { w: 45, r: 11 }, { w: 45, r: 10 }] },
          { working: [{ w: 47.5, r: 12 }, { w: 47.5, r: 11 }, { w: 47.5, r: 11 }] },
          { working: [{ w: 50, r: 12 }, { w: 50, r: 11 }, { w: 50, r: 11 }] },
          { working: [{ w: 52.5, r: 12 }, { w: 52.5, r: 11 }, { w: 52.5, r: 11 }] },
          { working: [{ w: 55, r: 12 }, { w: 55, r: 12 }, { w: 55, r: 11 }] },
          { working: [{ w: 57.5, r: 12 }, { w: 57.5, r: 12 }, { w: 57.5, r: 11 }] },
        ],
      },
      {
        slug: "rope-triceps-pushdown",
        targetSets: 3,
        targetReps: "12-15",
        restSeconds: 60,
        pinnedNote: "Split rope at bottom, keep upper arms locked vertical",
        progression: [
          { working: [{ w: 20, r: 14 }, { w: 20, r: 13 }, { w: 20, r: 12 }] },
          { working: [{ w: 22.5, r: 13 }, { w: 22.5, r: 12 }, { w: 22.5, r: 12 }] },
          { working: [{ w: 22.5, r: 15 }, { w: 22.5, r: 14 }, { w: 22.5, r: 13 }] },
          { working: [{ w: 25, r: 13 }, { w: 25, r: 13 }, { w: 25, r: 12 }] },
          { working: [{ w: 25, r: 15 }, { w: 25, r: 14 }, { w: 17.5, r: 12, type: "DROP" }] },
          { working: [{ w: 27.5, r: 14 }, { w: 27.5, r: 13 }, { w: 27.5, r: 13 }] },
        ],
      },
      {
        slug: "hammer-curl",
        targetSets: 3,
        targetReps: "10-12",
        restSeconds: 60,
        pinnedNote: "Thumbs up, alternate smoothly, pause 0.5s at peak",
        progression: [
          { working: [{ w: 12, r: 12 }, { w: 12, r: 11 }, { w: 12, r: 10 }] },
          { working: [{ w: 12, r: 12 }, { w: 12, r: 12 }, { w: 12, r: 12 }] },
          { working: [{ w: 14, r: 11 }, { w: 14, r: 10 }, { w: 14, r: 10 }] },
          { working: [{ w: 14, r: 12 }, { w: 14, r: 11 }, { w: 14, r: 11 }] },
          { working: [{ w: 16, r: 11 }, { w: 16, r: 10 }, { w: 16, r: 10 }] },
          { working: [{ w: 16, r: 12 }, { w: 16, r: 12 }, { w: 16, r: 11 }] },
        ],
      },
    ],
  },
  {
    slug: "lower-b",
    name: "Lower B",
    description: "Posterior hinge, unilateral quads & core stability",
    sortOrder: 4,
    dayOffsetInWeek: 5,
    exercises: [
      {
        slug: "romanian-deadlift",
        targetSets: 3,
        targetReps: "8-10",
        restSeconds: 150,
        pinnedNote: "Soft knees, push hips back until mid-shin, bar drags thighs",
        progression: [
          { warmup: [{ w: 60, r: 8 }], working: [{ w: 90, r: 10 }, { w: 90, r: 9 }, { w: 90, r: 9 }] },
          { warmup: [{ w: 60, r: 8 }], working: [{ w: 95, r: 9 }, { w: 95, r: 9 }, { w: 95, r: 8 }] },
          { warmup: [{ w: 65, r: 8 }], working: [{ w: 100, r: 9 }, { w: 100, r: 9 }, { w: 100, r: 8 }] },
          { warmup: [{ w: 70, r: 6 }], working: [{ w: 102.5, r: 10 }, { w: 102.5, r: 9 }, { w: 102.5, r: 9 }] },
          { warmup: [{ w: 70, r: 6 }], working: [{ w: 105, r: 10 }, { w: 105, r: 10 }, { w: 105, r: 9 }] },
          { warmup: [{ w: 75, r: 6 }], working: [{ w: 110, r: 10 }, { w: 110, r: 9 }, { w: 110, r: 9 }] },
        ],
      },
      {
        slug: "leg-press",
        targetSets: 3,
        targetReps: "10-12",
        restSeconds: 120,
        pinnedNote: "Feet low & shoulder-width, stop before lower back peels",
        progression: [
          { warmup: [{ w: 80, r: 10 }], working: [{ w: 140, r: 12 }, { w: 140, r: 11 }, { w: 140, r: 11 }] },
          { warmup: [{ w: 80, r: 10 }], working: [{ w: 150, r: 12 }, { w: 150, r: 11 }, { w: 150, r: 10 }] },
          { warmup: [{ w: 100, r: 8 }], working: [{ w: 155, r: 12 }, { w: 155, r: 12 }, { w: 155, r: 11 }] },
          { warmup: [{ w: 100, r: 8 }], working: [{ w: 160, r: 12 }, { w: 160, r: 12 }, { w: 160, r: 11 }] },
          { warmup: [{ w: 100, r: 8 }], working: [{ w: 170, r: 12 }, { w: 170, r: 11 }, { w: 170, r: 11 }] },
          { warmup: [{ w: 110, r: 8 }], working: [{ w: 175, r: 12 }, { w: 175, r: 12 }, { w: 175, r: 12, type: "FAILURE" }] },
        ],
      },
      {
        slug: "bulgarian-split-squat",
        targetSets: 3,
        targetReps: "10-12",
        restSeconds: 90,
        pinnedNote: "Back foot on roller, slight torso lean for glute/quad drive",
        progression: [
          { working: [{ w: 16, r: 10 }, { w: 16, r: 10 }, { w: 16, r: 10 }] },
          { working: [{ w: 18, r: 10 }, { w: 18, r: 10 }, { w: 18, r: 9 }] },
          { working: [{ w: 18, r: 12 }, { w: 18, r: 11 }, { w: 18, r: 10 }] },
          { working: [{ w: 20, r: 11 }, { w: 20, r: 10 }, { w: 20, r: 10 }] },
          { working: [{ w: 20, r: 12 }, { w: 20, r: 11 }, { w: 20, r: 11 }] },
          { working: [{ w: 22, r: 11 }, { w: 22, r: 11 }, { w: 22, r: 10 }] },
        ],
      },
      {
        slug: "lying-leg-curl",
        targetSets: 3,
        targetReps: "10-12",
        restSeconds: 75,
        pinnedNote: "Hips pressed into pad, explosive curl, 2s lower",
        progression: [
          { working: [{ w: 35, r: 12 }, { w: 35, r: 11 }, { w: 35, r: 10 }] },
          { working: [{ w: 37.5, r: 12 }, { w: 37.5, r: 11 }, { w: 37.5, r: 11 }] },
          { working: [{ w: 40, r: 12 }, { w: 40, r: 11 }, { w: 40, r: 11 }] },
          { working: [{ w: 42.5, r: 12 }, { w: 42.5, r: 11 }, { w: 42.5, r: 10 }] },
          { working: [{ w: 45, r: 12 }, { w: 45, r: 11 }, { w: 45, r: 11 }] },
          { working: [{ w: 47.5, r: 12 }, { w: 47.5, r: 12 }, { w: 47.5, r: 11 }] },
        ],
      },
      {
        slug: "cable-crunch",
        targetSets: 3,
        targetReps: "12-15",
        restSeconds: 60,
        pinnedNote: "Rope behind neck, flex spine toward knees, keep hips still",
        progression: [
          { working: [{ w: 30, r: 15 }, { w: 30, r: 14 }, { w: 30, r: 13 }] },
          { working: [{ w: 32.5, r: 15 }, { w: 32.5, r: 14 }, { w: 32.5, r: 14 }] },
          { working: [{ w: 35, r: 15 }, { w: 35, r: 14 }, { w: 35, r: 13 }] },
          { working: [{ w: 37.5, r: 15 }, { w: 37.5, r: 14 }, { w: 37.5, r: 14 }] },
          { working: [{ w: 40, r: 15 }, { w: 40, r: 14 }, { w: 40, r: 14 }] },
          { working: [{ w: 42.5, r: 15 }, { w: 42.5, r: 15 }, { w: 42.5, r: 14 }] },
        ],
      },
    ],
  },
];

async function main() {
  console.log("Resetting database...");
  await prisma.workoutSet.deleteMany();
  await prisma.workoutExercise.deleteMany();
  await prisma.workoutSession.deleteMany();
  await prisma.routineExercise.deleteMany();
  await prisma.routine.deleteMany();
  await prisma.exercise.deleteMany();
  await prisma.appSettings.deleteMany();

  await prisma.appSettings.create({
    data: {
      id: "default",
      unit: "kg",
      defaultRestSec: 90,
      defaultBarWeightKg: 20,
    },
  });

  console.log(`Seeding ${EXERCISES.length} exercises...`);
  const exerciseBySlug = new Map<string, string>();
  for (const ex of EXERCISES) {
    const created = await prisma.exercise.create({
      data: {
        slug: ex.slug,
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        equipment: ex.equipment,
        isCustom: false,
      },
    });
    exerciseBySlug.set(ex.slug, created.id);
  }

  console.log("Seeding 4-day Upper/Lower routines...");
  const routineBySlug = new Map<string, string>();
  for (const r of ROUTINES) {
    const createdRoutine = await prisma.routine.create({
      data: {
        slug: r.slug,
        name: r.name,
        description: r.description,
        sortOrder: r.sortOrder,
        exercises: {
          create: r.exercises.map((ex, idx) => ({
            exerciseId: exerciseBySlug.get(ex.slug)!,
            order: idx + 1,
            targetSets: ex.targetSets,
            targetReps: ex.targetReps,
            restSeconds: ex.restSeconds,
            pinnedNote: ex.pinnedNote,
          })),
        },
      },
    });
    routineBySlug.set(r.slug, createdRoutine.id);
  }

  // Build chronological 6-week schedule ending 1 day before today so current week is active
  const now = new Date();
  const baseDate = new Date(now);
  baseDate.setHours(18, 0, 0, 0);
  // Start 41 days ago so the final session (week 5, dayOffset 5) lands 1 day ago
  const scheduleStart = new Date(baseDate.getTime() - 41 * 24 * 60 * 60 * 1000);

  const scheduledSessions: Array<{
    weekIndex: number;
    routine: RoutineSeed;
    startedAt: Date;
  }> = [];

  for (let week = 0; week < 6; week++) {
    for (const routine of ROUTINES) {
      const daysOffset = week * 7 + routine.dayOffsetInWeek;
      const startedAt = new Date(scheduleStart.getTime() + daysOffset * 24 * 60 * 60 * 1000);
      scheduledSessions.push({ weekIndex: week, routine, startedAt });
    }
  }

  scheduledSessions.sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());

  // Track cumulative historical working sets per exercise for authentic PR detection
  const historyByExercise = new Map<string, SetPerformance[]>();

  console.log(`Seeding ${scheduledSessions.length} progressive workout sessions (6 weeks)...`);
  for (const item of scheduledSessions) {
    const durationSec = 48 * 60 + item.weekIndex * 90 + item.routine.sortOrder * 120;
    const completedAt = new Date(item.startedAt.getTime() + durationSec * 1000);
    const allSessionSets: SetPerformance[] = [];

    const exercisesCreate = item.routine.exercises.map((exCfg, exIdx) => {
      const exerciseId = exerciseBySlug.get(exCfg.slug)!;
      const weekPlan = exCfg.progression[item.weekIndex];
      const priorSets = historyByExercise.get(exerciseId) ?? [];

      const setsToCreate: Array<{
        setNumber: number;
        setType: SetType;
        weightKg: number;
        reps: number;
        completed: boolean;
        completedAt: Date;
        estimated1RM: number | null;
        isWeightPR: boolean;
        is1RMPR: boolean;
        isVolumePR: boolean;
      }> = [];

      let setNumber = 1;

      if (weekPlan.warmup) {
        for (const wu of weekPlan.warmup) {
          setsToCreate.push({
            setNumber: setNumber++,
            setType: "WARMUP",
            weightKg: wu.w,
            reps: wu.r,
            completed: true,
            completedAt: new Date(item.startedAt.getTime() + setNumber * 120 * 1000),
            estimated1RM: null,
            isWeightPR: false,
            is1RMPR: false,
            isVolumePR: false,
          });
          allSessionSets.push({
            weightKg: wu.w,
            reps: wu.r,
            setType: "WARMUP",
            completed: true,
          });
        }
      }

      for (const wk of weekPlan.working) {
        const setType: SetType = wk.type ?? "NORMAL";
        const candidate: SetPerformance = {
          weightKg: wk.w,
          reps: wk.r,
          setType,
          completed: true,
        };
        const pr = detectPersonalRecords(candidate, priorSets);
        const estimated1RM = calculateEpley1RM(wk.w, wk.r);

        setsToCreate.push({
          setNumber: setNumber++,
          setType,
          weightKg: wk.w,
          reps: wk.r,
          completed: true,
          completedAt: new Date(item.startedAt.getTime() + (exIdx * 6 + setNumber) * 120 * 1000),
          estimated1RM,
          isWeightPR: pr.isWeightPR,
          is1RMPR: pr.is1RMPR,
          isVolumePR: pr.isVolumePR,
        });

        priorSets.push(candidate);
        allSessionSets.push(candidate);
      }

      historyByExercise.set(exerciseId, priorSets);

      return {
        exerciseId,
        order: exIdx + 1,
        pinnedNote: exCfg.pinnedNote,
        restSeconds: exCfg.restSeconds,
        sets: {
          create: setsToCreate,
        },
      };
    });

    const totalVolumeKg = calculateSessionVolumeKg(allSessionSets);

    await prisma.workoutSession.create({
      data: {
        name: item.routine.name,
        routineId: routineBySlug.get(item.routine.slug)!,
        startedAt: item.startedAt,
        completedAt,
        durationSec,
        totalVolumeKg,
        exercises: {
          create: exercisesCreate,
        },
      },
    });
  }

  const [exCount, routineCount, sessionCount, setCount] = await Promise.all([
    prisma.exercise.count(),
    prisma.routine.count(),
    prisma.workoutSession.count(),
    prisma.workoutSet.count(),
  ]);

  console.log(
    `Seed complete: ${exCount} exercises, ${routineCount} routines, ${sessionCount} sessions, ${setCount} sets.`
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
