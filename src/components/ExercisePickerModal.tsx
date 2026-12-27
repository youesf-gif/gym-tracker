"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { MUSCLE_GROUPS } from "@/lib/fitness";

export interface ExerciseOption {
  id: string;
  name: string;
  muscleGroup: string;
  equipment: string;
}

interface ExercisePickerModalProps {
  open: boolean;
  title: string;
  exercises: ExerciseOption[];
  excludeExerciseId?: string;
  onSelect: (exercise: ExerciseOption) => void;
  onClose: () => void;
}

export function ExercisePickerModal({
  open,
  title,
  exercises,
  excludeExerciseId,
  onSelect,
  onClose,
}: ExercisePickerModalProps) {
  const [query, setQuery] = useState("");
  const [muscleFilter, setMuscleFilter] = useState<string>("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (excludeExerciseId && ex.id === excludeExerciseId) return false;
      if (muscleFilter !== "All" && ex.muscleGroup !== muscleFilter) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.muscleGroup.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
      );
    });
  }, [exercises, excludeExerciseId, muscleFilter, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex max-h-[88vh] w-full max-w-md flex-col rounded-t-2xl border border-[#22262E] bg-[#121418] sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#22262E] px-4 py-3">
          <h2 className="font-display text-xl font-bold uppercase tracking-wide text-[#F4F5F7]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exercise picker"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#22262E] bg-[#191C22] text-[#8E95A2]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-[#22262E] p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E95A2]" />
            <input
              type="text"
              placeholder="Search exercise or equipment..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#22262E] bg-[#191C22] pl-9 pr-3 text-sm text-[#F4F5F7] placeholder-[#5A6170] focus:border-[#CCFF00] focus:outline-none"
            />
          </div>

          <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
            {["All", ...MUSCLE_GROUPS].map((group) => {
              const active = muscleFilter === group;
              return (
                <button
                  key={group}
                  type="button"
                  onClick={() => setMuscleFilter(group)}
                  className={`min-h-[34px] shrink-0 rounded-md border px-2.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#CCFF00] bg-[#CCFF00] text-[#0A0B0D]"
                      : "border-[#22262E] bg-[#191C22] text-[#8E95A2]"
                  }`}
                >
                  {group}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#8E95A2]">
              No matching exercises found.
            </p>
          ) : (
            <div className="space-y-1.5">
              {filtered.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    onSelect(ex);
                    onClose();
                  }}
                  className="flex min-h-[52px] w-full items-center justify-between rounded-lg border border-[#22262E] bg-[#191C22] px-3 py-2 text-left transition-colors hover:border-[#CCFF00]/60"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#F4F5F7]">
                      {ex.name}
                    </div>
                    <div className="text-xs text-[#8E95A2]">
                      {ex.muscleGroup} · {ex.equipment}
                    </div>
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#CCFF00]">
                    Select
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
