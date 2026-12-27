export const STARTER_SEED_EPOCH = "2025-01-01T00:00:00.000Z";

export interface DefaultExerciseSeed {
  id: string;
  slug: string;
  name: string;
  muscleGroup: string;
  equipment: string;
}

export interface DefaultRoutineExerciseSeed {
  id: string;
  routineId: string;
  exerciseId: string;
  order: number;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  pinnedNote: string | null;
}

export interface DefaultRoutineSeed {
  id: string;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
}

export const DEFAULT_EXERCISES: DefaultExerciseSeed[] = [
  // Chest (5)
  { id: "00000000-0000-4000-8000-000000000001", slug: "bench-press", name: "Bench Press", muscleGroup: "Chest", equipment: "Barbell" },
  { id: "00000000-0000-4000-8000-000000000002", slug: "incline-dumbbell-press", name: "Incline Dumbbell Press", muscleGroup: "Chest", equipment: "Dumbbell" },
  { id: "00000000-0000-4000-8000-000000000003", slug: "cable-chest-fly", name: "Cable Chest Fly", muscleGroup: "Chest", equipment: "Cable" },
  { id: "00000000-0000-4000-8000-000000000004", slug: "machine-chest-press", name: "Machine Chest Press", muscleGroup: "Chest", equipment: "Machine" },
  { id: "00000000-0000-4000-8000-000000000005", slug: "weighted-dip", name: "Weighted Dip", muscleGroup: "Chest", equipment: "Bodyweight" },

  // Back (6)
  { id: "00000000-0000-4000-8000-000000000006", slug: "lat-pulldown", name: "Lat Pulldown", muscleGroup: "Back", equipment: "Cable" },
  { id: "00000000-0000-4000-8000-000000000007", slug: "barbell-row", name: "Barbell Row", muscleGroup: "Back", equipment: "Barbell" },
  { id: "00000000-0000-4000-8000-000000000008", slug: "seated-cable-row", name: "Seated Cable Row", muscleGroup: "Back", equipment: "Cable" },
  { id: "00000000-0000-4000-8000-000000000009", slug: "chest-supported-row", name: "Chest-Supported Row", muscleGroup: "Back", equipment: "Machine" },
  { id: "00000000-0000-4000-8000-000000000010", slug: "pull-up", name: "Pull-Up", muscleGroup: "Back", equipment: "Bodyweight" },
  { id: "00000000-0000-4000-8000-000000000011", slug: "face-pull", name: "Face Pull", muscleGroup: "Back", equipment: "Cable" },

  // Quads (5)
  { id: "00000000-0000-4000-8000-000000000012", slug: "barbell-back-squat", name: "Barbell Back Squat", muscleGroup: "Quads", equipment: "Barbell" },
  { id: "00000000-0000-4000-8000-000000000013", slug: "leg-extension", name: "Leg Extension", muscleGroup: "Quads", equipment: "Machine" },
  { id: "00000000-0000-4000-8000-000000000014", slug: "leg-press", name: "Leg Press", muscleGroup: "Quads", equipment: "Machine" },
  { id: "00000000-0000-4000-8000-000000000015", slug: "bulgarian-split-squat", name: "Bulgarian Split Squat", muscleGroup: "Quads", equipment: "Dumbbell" },
  { id: "00000000-0000-4000-8000-000000000016", slug: "hack-squat", name: "Hack Squat", muscleGroup: "Quads", equipment: "Machine" },

  // Hamstrings/Glutes (5)
  { id: "00000000-0000-4000-8000-000000000017", slug: "seated-leg-curl", name: "Seated Leg Curl", muscleGroup: "Hamstrings/Glutes", equipment: "Machine" },
  { id: "00000000-0000-4000-8000-000000000018", slug: "hip-thrust", name: "Hip Thrust", muscleGroup: "Hamstrings/Glutes", equipment: "Barbell" },
  { id: "00000000-0000-4000-8000-000000000019", slug: "romanian-deadlift", name: "Romanian Deadlift", muscleGroup: "Hamstrings/Glutes", equipment: "Barbell" },
  { id: "00000000-0000-4000-8000-000000000020", slug: "lying-leg-curl", name: "Lying Leg Curl", muscleGroup: "Hamstrings/Glutes", equipment: "Machine" },
  { id: "00000000-0000-4000-8000-000000000021", slug: "glute-cable-kickback", name: "Glute Cable Kickback", muscleGroup: "Hamstrings/Glutes", equipment: "Cable" },

  // Shoulders (5)
  { id: "00000000-0000-4000-8000-000000000022", slug: "seated-dumbbell-lateral-raises", name: "Seated Dumbbell Lateral Raises", muscleGroup: "Shoulders", equipment: "Dumbbell" },
  { id: "00000000-0000-4000-8000-000000000023", slug: "overhead-barbell-press", name: "Overhead Barbell Press", muscleGroup: "Shoulders", equipment: "Barbell" },
  { id: "00000000-0000-4000-8000-000000000024", slug: "dumbbell-shoulder-press", name: "Dumbbell Shoulder Press", muscleGroup: "Shoulders", equipment: "Dumbbell" },
  { id: "00000000-0000-4000-8000-000000000025", slug: "cable-lateral-raise", name: "Cable Lateral Raise", muscleGroup: "Shoulders", equipment: "Cable" },
  { id: "00000000-0000-4000-8000-000000000026", slug: "reverse-pec-deck", name: "Reverse Pec Deck", muscleGroup: "Shoulders", equipment: "Machine" },

  // Arms (5)
  { id: "00000000-0000-4000-8000-000000000027", slug: "ez-bar-curl", name: "EZ-Bar Curl", muscleGroup: "Arms", equipment: "EZ-Bar" },
  { id: "00000000-0000-4000-8000-000000000028", slug: "hammer-curl", name: "Hammer Curl", muscleGroup: "Arms", equipment: "Dumbbell" },
  { id: "00000000-0000-4000-8000-000000000029", slug: "incline-dumbbell-curl", name: "Incline Dumbbell Curl", muscleGroup: "Arms", equipment: "Dumbbell" },
  { id: "00000000-0000-4000-8000-000000000030", slug: "rope-triceps-pushdown", name: "Rope Triceps Pushdown", muscleGroup: "Arms", equipment: "Cable" },
  { id: "00000000-0000-4000-8000-000000000031", slug: "overhead-cable-triceps-extension", name: "Overhead Cable Triceps Extension", muscleGroup: "Arms", equipment: "Cable" },

  // Core (4)
  { id: "00000000-0000-4000-8000-000000000032", slug: "lying-leg-raises", name: "Lying Leg Raises", muscleGroup: "Core", equipment: "Bodyweight" },
  { id: "00000000-0000-4000-8000-000000000033", slug: "cable-crunch", name: "Cable Crunch", muscleGroup: "Core", equipment: "Cable" },
  { id: "00000000-0000-4000-8000-000000000034", slug: "hanging-knee-raise", name: "Hanging Knee Raise", muscleGroup: "Core", equipment: "Bodyweight" },
  { id: "00000000-0000-4000-8000-000000000035", slug: "ab-wheel-rollout", name: "Ab Wheel Rollout", muscleGroup: "Core", equipment: "Bodyweight" },
];

const EXERCISE_ID_BY_SLUG = new Map(DEFAULT_EXERCISES.map((e) => [e.slug, e.id]));

function exId(slug: string): string {
  const id = EXERCISE_ID_BY_SLUG.get(slug);
  if (!id) throw new Error(`Unknown starter exercise slug: ${slug}`);
  return id;
}

export const STARTER_ROUTINES: DefaultRoutineSeed[] = [
  {
    id: "00000000-0000-4000-8100-000000000001",
    slug: "upper-a",
    name: "Upper A",
    description: "Horizontal push & vertical pull strength emphasis",
    sortOrder: 1,
  },
  {
    id: "00000000-0000-4000-8100-000000000002",
    slug: "lower-a",
    name: "Lower A",
    description: "Quad-dominant squat & posterior chain balance",
    sortOrder: 2,
  },
  {
    id: "00000000-0000-4000-8100-000000000003",
    slug: "upper-b",
    name: "Upper B",
    description: "Vertical push, upper chest & arm hypertrophy",
    sortOrder: 3,
  },
  {
    id: "00000000-0000-4000-8100-000000000004",
    slug: "lower-b",
    name: "Lower B",
    description: "Posterior hinge, unilateral quads & core stability",
    sortOrder: 4,
  },
];

export const STARTER_ROUTINE_EXERCISES: DefaultRoutineExerciseSeed[] = [
  // Upper A
  {
    id: "00000000-0000-4000-8200-000000000001",
    routineId: "00000000-0000-4000-8100-000000000001",
    exerciseId: exId("bench-press"),
    order: 1,
    targetSets: 3,
    targetReps: "6-8",
    restSeconds: 150,
    pinnedNote: "Arch set, pinkies on ring, 1s pause at chest",
  },
  {
    id: "00000000-0000-4000-8200-000000000002",
    routineId: "00000000-0000-4000-8100-000000000001",
    exerciseId: exId("lat-pulldown"),
    order: 2,
    targetSets: 3,
    targetReps: "8-10",
    restSeconds: 90,
    pinnedNote: "Thigh pad notch 4, drive elbows to hips, full stretch",
  },
  {
    id: "00000000-0000-4000-8200-000000000003",
    routineId: "00000000-0000-4000-8100-000000000001",
    exerciseId: exId("seated-cable-row"),
    order: 3,
    targetSets: 3,
    targetReps: "10-12",
    restSeconds: 90,
    pinnedNote: "Neutral V-grip, chest tall, 1s squeeze at sternum",
  },
  {
    id: "00000000-0000-4000-8200-000000000004",
    routineId: "00000000-0000-4000-8100-000000000001",
    exerciseId: exId("seated-dumbbell-lateral-raises"),
    order: 4,
    targetSets: 3,
    targetReps: "12-15",
    restSeconds: 60,
    pinnedNote: "Bench upright 85 deg, slight forward lean, lead with elbows",
  },
  {
    id: "00000000-0000-4000-8200-000000000005",
    routineId: "00000000-0000-4000-8100-000000000001",
    exerciseId: exId("ez-bar-curl"),
    order: 5,
    targetSets: 3,
    targetReps: "10-12",
    restSeconds: 60,
    pinnedNote: "Elbows pinned to ribs, 2s eccentric, zero hip swing",
  },

  // Lower A
  {
    id: "00000000-0000-4000-8200-000000000006",
    routineId: "00000000-0000-4000-8100-000000000002",
    exerciseId: exId("barbell-back-squat"),
    order: 1,
    targetSets: 3,
    targetReps: "6-8",
    restSeconds: 180,
    pinnedNote: "Rack pin 11, heels elevated, brace hard before descent",
  },
  {
    id: "00000000-0000-4000-8200-000000000007",
    routineId: "00000000-0000-4000-8100-000000000002",
    exerciseId: exId("seated-leg-curl"),
    order: 2,
    targetSets: 3,
    targetReps: "10-12",
    restSeconds: 90,
    pinnedNote: "Seat back 3, ankle pad 2, pull toes up and pause at bottom",
  },
  {
    id: "00000000-0000-4000-8200-000000000008",
    routineId: "00000000-0000-4000-8100-000000000002",
    exerciseId: exId("leg-extension"),
    order: 3,
    targetSets: 3,
    targetReps: "12-15",
    restSeconds: 75,
    pinnedNote: "Seat depth 4, shin pad low, 1s squeeze at top",
  },
  {
    id: "00000000-0000-4000-8200-000000000009",
    routineId: "00000000-0000-4000-8100-000000000002",
    exerciseId: exId("hip-thrust"),
    order: 4,
    targetSets: 3,
    targetReps: "8-10",
    restSeconds: 120,
    pinnedNote: "Chin tucked, shins vertical at top, 1s glute lockout",
  },
  {
    id: "00000000-0000-4000-8200-000000000010",
    routineId: "00000000-0000-4000-8100-000000000002",
    exerciseId: exId("lying-leg-raises"),
    order: 5,
    targetSets: 3,
    targetReps: "12-15",
    restSeconds: 60,
    pinnedNote: "Press lower back into bench, control descent to 10cm",
  },

  // Upper B
  {
    id: "00000000-0000-4000-8200-000000000011",
    routineId: "00000000-0000-4000-8100-000000000003",
    exerciseId: exId("overhead-barbell-press"),
    order: 1,
    targetSets: 3,
    targetReps: "6-8",
    restSeconds: 150,
    pinnedNote: "Squeeze glutes, bar clears chin vertically, lock overhead",
  },
  {
    id: "00000000-0000-4000-8200-000000000012",
    routineId: "00000000-0000-4000-8100-000000000003",
    exerciseId: exId("incline-dumbbell-press"),
    order: 2,
    targetSets: 3,
    targetReps: "8-10",
    restSeconds: 120,
    pinnedNote: "Bench angle 30 deg, deep stretch at bottom, 45 deg elbows",
  },
  {
    id: "00000000-0000-4000-8200-000000000013",
    routineId: "00000000-0000-4000-8100-000000000003",
    exerciseId: exId("chest-supported-row"),
    order: 3,
    targetSets: 3,
    targetReps: "10-12",
    restSeconds: 90,
    pinnedNote: "Chest pad notch 3, protract shoulders fully at bottom",
  },
  {
    id: "00000000-0000-4000-8200-000000000014",
    routineId: "00000000-0000-4000-8100-000000000003",
    exerciseId: exId("rope-triceps-pushdown"),
    order: 4,
    targetSets: 3,
    targetReps: "12-15",
    restSeconds: 60,
    pinnedNote: "Split rope at bottom, keep upper arms locked vertical",
  },
  {
    id: "00000000-0000-4000-8200-000000000015",
    routineId: "00000000-0000-4000-8100-000000000003",
    exerciseId: exId("hammer-curl"),
    order: 5,
    targetSets: 3,
    targetReps: "10-12",
    restSeconds: 60,
    pinnedNote: "Thumbs up, alternate smoothly, pause 0.5s at peak",
  },

  // Lower B
  {
    id: "00000000-0000-4000-8200-000000000016",
    routineId: "00000000-0000-4000-8100-000000000004",
    exerciseId: exId("romanian-deadlift"),
    order: 1,
    targetSets: 3,
    targetReps: "8-10",
    restSeconds: 150,
    pinnedNote: "Soft knees, push hips back until mid-shin, bar drags thighs",
  },
  {
    id: "00000000-0000-4000-8200-000000000017",
    routineId: "00000000-0000-4000-8100-000000000004",
    exerciseId: exId("leg-press"),
    order: 2,
    targetSets: 3,
    targetReps: "10-12",
    restSeconds: 120,
    pinnedNote: "Feet low & shoulder-width, stop before lower back peels",
  },
  {
    id: "00000000-0000-4000-8200-000000000018",
    routineId: "00000000-0000-4000-8100-000000000004",
    exerciseId: exId("bulgarian-split-squat"),
    order: 3,
    targetSets: 3,
    targetReps: "10-12",
    restSeconds: 90,
    pinnedNote: "Back foot on roller, slight torso lean for glute/quad drive",
  },
  {
    id: "00000000-0000-4000-8200-000000000019",
    routineId: "00000000-0000-4000-8100-000000000004",
    exerciseId: exId("lying-leg-curl"),
    order: 4,
    targetSets: 3,
    targetReps: "10-12",
    restSeconds: 75,
    pinnedNote: "Hips pressed into pad, explosive curl, 2s lower",
  },
  {
    id: "00000000-0000-4000-8200-000000000020",
    routineId: "00000000-0000-4000-8100-000000000004",
    exerciseId: exId("cable-crunch"),
    order: 5,
    targetSets: 3,
    targetReps: "12-15",
    restSeconds: 60,
    pinnedNote: "Rope behind neck, flex spine toward knees, keep hips still",
  },
];
