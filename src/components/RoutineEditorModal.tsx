"use client";

import { useState } from "react";
import { Plus, Trash2, X, StickyNote } from "lucide-react";
import { ExercisePickerModal, type ExerciseOption } from "./ExercisePickerModal";
import { createRoutine, updateRoutine } from "@/lib/local-repo";

export interface EditableRoutineExercise {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  pinnedNote: string;
}

export interface EditableRoutine {
  id?: string;
  name: string;
  description: string;
  exercises: EditableRoutineExercise[];
}

interface RoutineEditorModalProps {
  open: boolean;
  initialRoutine: EditableRoutine | null;
  allExercises: ExerciseOption[];
  onClose: () => void;
  onSaved: () => void;
}

export function RoutineEditorModal({
  open,
  initialRoutine,
  allExercises,
  onClose,
  onSaved,
}: RoutineEditorModalProps) {
  const [name, setName] = useState(initialRoutine?.name ?? "");
  const [description, setDescription] = useState(initialRoutine?.description ?? "");
  const [exercises, setExercises] = useState<EditableRoutineExercise[]>(
    initialRoutine?.exercises ?? []
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const isEditing = Boolean(initialRoutine?.id);

  const handleAddExercise = (ex: ExerciseOption) => {
    setExercises((prev) => [
      ...prev,
      {
        exerciseId: ex.id,
        exerciseName: ex.name,
        muscleGroup: ex.muscleGroup,
        targetSets: 3,
        targetReps: "8-12",
        restSeconds: 90,
        pinnedNote: "",
      },
    ]);
  };

  const updateRow = (
    idx: number,
    patch: Partial<EditableRoutineExercise>
  ) => {
    setExercises((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const removeRow = (idx: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError("Routine name is required.");
      return;
    }
    if (exercises.length === 0) {
      setError("Add at least one exercise.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        exercises: exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          targetSets: Math.max(1, Math.min(12, Number(ex.targetSets) || 3)),
          targetReps: ex.targetReps.trim() || "8-10",
          restSeconds: Math.max(15, Math.min(600, Number(ex.restSeconds) || 90)),
          pinnedNote: ex.pinnedNote.trim() || null,
        })),
      };

      if (isEditing) {
        await updateRoutine(initialRoutine!.id!, payload);
      } else {
        await createRoutine(payload);
      }

      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save routine");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? "Edit Routine" : "New Routine"}
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col rounded-t-2xl border border-[#22262E] bg-[#121418] sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#22262E] px-4 py-3">
          <h2 className="font-display text-xl font-bold uppercase tracking-wide text-[#F4F5F7]">
            {isEditing ? "Edit Routine" : "Create Routine"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close routine editor"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#22262E] bg-[#191C22] text-[#8E95A2]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {error && (
            <div className="rounded-lg border border-[#FF453A]/40 bg-[#FF453A]/10 px-3 py-2 text-xs font-medium text-[#FF453A]">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#8E95A2]">
              Routine Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Push Day A"
              className="min-h-[44px] w-full rounded-lg border border-[#22262E] bg-[#191C22] px-3 text-sm font-semibold text-[#F4F5F7] focus:border-[#CCFF00] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#8E95A2]">
              Focus / Notes
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional split focus..."
              className="min-h-[44px] w-full rounded-lg border border-[#22262E] bg-[#191C22] px-3 text-sm text-[#F4F5F7] focus:border-[#CCFF00] focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8E95A2]">
                Exercises ({exercises.length})
              </span>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="flex min-h-[36px] items-center gap-1 rounded-lg bg-[#CCFF00] px-3 text-xs font-bold uppercase tracking-wider text-[#0A0B0D]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Exercise
              </button>
            </div>

            {exercises.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#22262E] bg-[#0A0B0D] p-6 text-center text-xs text-[#8E95A2]">
                Tap &ldquo;Add Exercise&rdquo; to build this routine.
              </div>
            ) : (
              <div className="space-y-3">
                {exercises.map((ex, idx) => (
                  <div
                    key={`${ex.exerciseId}-${idx}`}
                    className="rounded-xl border border-[#22262E] bg-[#0A0B0D] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#F4F5F7]">
                          {idx + 1}. {ex.exerciseName}
                        </div>
                        <div className="text-[11px] text-[#8E95A2]">
                          {ex.muscleGroup}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        aria-label={`Remove ${ex.exerciseName}`}
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#8E95A2] hover:bg-[#191C22] hover:text-[#FF453A]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 grid grid-cols-3 gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] uppercase tracking-wider text-[#5A6170]">
                          Sets
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={12}
                          value={ex.targetSets}
                          onChange={(e) =>
                            updateRow(idx, {
                              targetSets: parseInt(e.target.value, 10) || 1,
                            })
                          }
                          className="font-mono-num min-h-[38px] w-full rounded border border-[#22262E] bg-[#191C22] px-2 text-center text-sm font-semibold text-[#F4F5F7]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] uppercase tracking-wider text-[#5A6170]">
                          Reps
                        </label>
                        <input
                          type="text"
                          value={ex.targetReps}
                          onChange={(e) =>
                            updateRow(idx, { targetReps: e.target.value })
                          }
                          className="font-mono-num min-h-[38px] w-full rounded border border-[#22262E] bg-[#191C22] px-2 text-center text-sm font-semibold text-[#F4F5F7]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] uppercase tracking-wider text-[#5A6170]">
                          Rest (s)
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={15}
                          max={600}
                          step={15}
                          value={ex.restSeconds}
                          onChange={(e) =>
                            updateRow(idx, {
                              restSeconds: parseInt(e.target.value, 10) || 90,
                            })
                          }
                          className="font-mono-num min-h-[38px] w-full rounded border border-[#22262E] bg-[#191C22] px-2 text-center text-sm font-semibold text-[#F4F5F7]"
                        />
                      </div>
                    </div>

                    <div className="mt-2.5">
                      <label className="mb-1 flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#8E95A2]">
                        <StickyNote className="h-3 w-3 text-[#CCFF00]" />
                        Pinned Session Note
                      </label>
                      <input
                        type="text"
                        value={ex.pinnedNote}
                        onChange={(e) =>
                          updateRow(idx, { pinnedNote: e.target.value })
                        }
                        placeholder="e.g., Seat height 4, pause at bottom"
                        className="min-h-[38px] w-full rounded border border-[#22262E] bg-[#191C22] px-2.5 text-xs text-[#F4F5F7] placeholder-[#5A6170] focus:border-[#CCFF00] focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-2 border-t border-[#22262E] p-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-lg border border-[#22262E] bg-[#191C22] text-sm font-semibold text-[#F4F5F7]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="min-h-[44px] flex-1 rounded-lg bg-[#CCFF00] px-4 text-sm font-bold uppercase tracking-wider text-[#0A0B0D] disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Routine"}
          </button>
        </div>
      </div>

      <ExercisePickerModal
        open={pickerOpen}
        title="Add Exercise to Routine"
        exercises={allExercises}
        onSelect={handleAddExercise}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
