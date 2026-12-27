"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Play,
  Plus,
  Pencil,
  StickyNote,
  Zap,
  ArrowRight,
  Trash2,
} from "lucide-react";
import {
  RoutineEditorModal,
  type EditableRoutine,
} from "./RoutineEditorModal";
import {
  discardWorkoutSession,
  getActiveSessionSummary,
  listExercisesWithStats,
  listRoutinesWithDetails,
  startWorkoutSession,
  type RoutineWithDetails,
} from "@/lib/local-repo";
import { useSync } from "./SyncProvider";

export function WorkoutHomeClient() {
  const router = useRouter();
  const { dbReady } = useSync();

  const routines = useLiveQuery(
    () => (dbReady ? listRoutinesWithDetails() : Promise.resolve(undefined)),
    [dbReady],
    undefined
  );
  const allExercises = useLiveQuery(
    () => (dbReady ? listExercisesWithStats() : Promise.resolve([])),
    [dbReady],
    []
  );
  const activeSession = useLiveQuery(
    () => (dbReady ? getActiveSessionSummary() : Promise.resolve(null)),
    [dbReady],
    null
  );

  const [startingId, setStartingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<EditableRoutine | null>(
    null
  );

  const loading = !dbReady || routines === undefined;

  const startSession = async (routineId: string | null) => {
    setStartingId(routineId ?? "blank");
    try {
      const id = await startWorkoutSession(routineId ? { routineId } : {});
      router.push(`/workout/${id}`);
    } catch (err) {
      console.error(err);
      setStartingId(null);
    }
  };

  const discardActive = async () => {
    if (!activeSession) return;
    await discardWorkoutSession(activeSession.id);
  };

  const openNewRoutine = () => {
    setEditingRoutine({
      name: "",
      description: "",
      exercises: [],
    });
    setEditorOpen(true);
  };

  const openEditRoutine = (r: RoutineWithDetails) => {
    setEditingRoutine({
      id: r.id,
      name: r.name,
      description: r.description ?? "",
      exercises: r.exercises.map((re) => ({
        exerciseId: re.exerciseId,
        exerciseName: re.exercise.name,
        muscleGroup: re.exercise.muscleGroup,
        targetSets: re.targetSets,
        targetReps: re.targetReps,
        restSeconds: re.restSeconds,
        pinnedNote: re.pinnedNote ?? "",
      })),
    });
    setEditorOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Active Session Resume Banner */}
      {activeSession && (
        <div className="rounded-xl border border-[#CCFF00]/50 bg-[#CCFF00]/10 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#CCFF00]">
                Active Session In Progress
              </p>
              <h2 className="font-display text-xl font-bold uppercase text-[#F4F5F7]">
                {activeSession.name}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={discardActive}
                aria-label="Discard active session"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#22262E] bg-[#121418] text-[#8E95A2] hover:text-[#FF453A]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => router.push(`/workout/${activeSession.id}`)}
                className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#CCFF00] px-3.5 text-xs font-bold uppercase tracking-wider text-[#0A0B0D]"
              >
                <span>Resume</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Start Actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={startingId !== null}
          onClick={() => startSession(null)}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#22262E] bg-[#121418] px-3 text-xs font-bold uppercase tracking-wider text-[#F4F5F7] transition-colors hover:border-[#CCFF00]/50 disabled:opacity-60"
        >
          <Zap className="h-4 w-4 text-[#CCFF00]" />
          <span>{startingId === "blank" ? "Starting..." : "Blank Workout"}</span>
        </button>

        <button
          type="button"
          onClick={openNewRoutine}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#22262E] bg-[#121418] px-3 text-xs font-bold uppercase tracking-wider text-[#F4F5F7] transition-colors hover:border-[#CCFF00]/50"
        >
          <Plus className="h-4 w-4 text-[#CCFF00]" />
          <span>New Routine</span>
        </button>
      </div>

      {/* Routines List */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold uppercase tracking-wider text-[#8E95A2]">
            Training Split
          </h2>
          <span className="font-mono-num text-xs text-[#5A6170]">
            {(routines ?? []).length} routines
          </span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-xl border border-[#22262E] bg-[#121418]"
              />
            ))}
          </div>
        ) : routines.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#22262E] bg-[#121418] p-8 text-center text-sm text-[#8E95A2]">
            No routines yet. Create one to get started.
          </div>
        ) : (
          <div className="space-y-3">
            {routines.map((routine) => {
              const notesCount = routine.exercises.filter((e) => e.pinnedNote).length;
              return (
                <article
                  key={routine.id}
                  className="rounded-xl border border-[#22262E] bg-[#121418] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-2xl font-bold uppercase leading-none text-[#F4F5F7]">
                        {routine.name}
                      </h3>
                      {routine.description && (
                        <p className="mt-1 text-xs text-[#8E95A2]">
                          {routine.description}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditRoutine(routine)}
                      aria-label={`Edit ${routine.name}`}
                      className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-[#22262E] bg-[#191C22] text-[#8E95A2] hover:text-[#F4F5F7]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Exercise Preview */}
                  <ul className="mt-3 space-y-1 border-t border-[#22262E] pt-3">
                    {routine.exercises.slice(0, 4).map((re) => (
                      <li
                        key={re.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate text-[#F4F5F7]">
                          {re.exercise.name}
                        </span>
                        <span className="font-mono-num shrink-0 text-[#8E95A2]">
                          {re.targetSets} × {re.targetReps}
                        </span>
                      </li>
                    ))}
                    {routine.exercises.length > 4 && (
                      <li className="text-[11px] text-[#5A6170]">
                        +{routine.exercises.length - 4} more exercises
                      </li>
                    )}
                  </ul>

                  <div className="mt-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-[11px] text-[#8E95A2]">
                      {notesCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <StickyNote className="h-3.5 w-3.5 text-[#CCFF00]" />
                          {notesCount} pinned
                        </span>
                      )}
                      {routine.lastSession && (
                        <span className="font-mono-num text-[#5A6170]">
                          Last:{" "}
                          {new Date(
                            routine.lastSession.completedAt
                          ).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={startingId !== null}
                      onClick={() => startSession(routine.id)}
                      className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#CCFF00] px-4 text-xs font-bold uppercase tracking-wider text-[#0A0B0D] transition-opacity disabled:opacity-60"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>
                        {startingId === routine.id ? "Loading..." : "Start"}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <RoutineEditorModal
        key={editingRoutine?.id ?? (editorOpen ? "new" : "closed")}
        open={editorOpen}
        initialRoutine={editingRoutine}
        allExercises={allExercises}
        onClose={() => setEditorOpen(false)}
        onSaved={() => {}}
      />
    </div>
  );
}
