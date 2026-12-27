"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Search, Trophy, X } from "lucide-react";
import { MUSCLE_GROUPS } from "@/lib/fitness";
import {
  createCustomExercise,
  listExercisesWithStats,
  type ExerciseWithStats,
} from "@/lib/local-repo";
import { useUnit } from "./UnitProvider";
import { useSync } from "./SyncProvider";
import { formatWeight } from "@/lib/units";

const EQUIPMENT_OPTIONS = [
  "Barbell",
  "Dumbbell",
  "Cable",
  "Machine",
  "EZ-Bar",
  "Bodyweight",
];

export function ExercisesClient() {
  const { unit } = useUnit();
  const { dbReady } = useSync();
  const exercises = useLiveQuery(
    () => (dbReady ? listExercisesWithStats() : Promise.resolve(undefined)),
    [dbReady],
    undefined
  );

  const [query, setQuery] = useState("");
  const [muscleFilter, setMuscleFilter] = useState<string>("All");

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newMuscle, setNewMuscle] = useState<string>(MUSCLE_GROUPS[0]);
  const [newEquip, setNewEquip] = useState<string>(EQUIPMENT_OPTIONS[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loading = !dbReady || exercises === undefined;

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = (exercises ?? []).filter((ex) => {
      if (muscleFilter !== "All" && ex.muscleGroup !== muscleFilter) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.muscleGroup.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
      );
    });

    const map = new Map<string, ExerciseWithStats[]>();
    for (const ex of filtered) {
      const list = map.get(ex.muscleGroup) ?? [];
      list.push(ex);
      map.set(ex.muscleGroup, list);
    }
    return Array.from(map.entries());
  }, [exercises, muscleFilter, query]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setError("Exercise name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createCustomExercise({
        name: newName.trim(),
        muscleGroup: newMuscle,
        equipment: newEquip,
      });
      setNewName("");
      setCreateOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create exercise");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E95A2]" />
          <input
            type="text"
            placeholder="Search exercises..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[#22262E] bg-[#121418] pl-9 pr-3 text-sm text-[#F4F5F7] placeholder-[#5A6170] focus:border-[#CCFF00] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-[#CCFF00] px-3.5 text-xs font-bold uppercase tracking-wider text-[#0A0B0D]"
        >
          <Plus className="h-4 w-4" />
          New
        </button>
      </div>

      {/* Muscle Group Filter Chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {["All", ...MUSCLE_GROUPS].map((group) => {
          const active = muscleFilter === group;
          return (
            <button
              key={group}
              type="button"
              onClick={() => setMuscleFilter(group)}
              className={`min-h-[36px] shrink-0 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                active
                  ? "border-[#CCFF00] bg-[#CCFF00] text-[#0A0B0D]"
                  : "border-[#22262E] bg-[#121418] text-[#8E95A2]"
              }`}
            >
              {group}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-[#22262E] bg-[#121418]"
            />
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#22262E] bg-[#121418] p-8 text-center text-sm text-[#8E95A2]">
          No exercises match your search.
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([groupName, items]) => (
            <section key={groupName}>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-lg font-bold uppercase tracking-wider text-[#CCFF00]">
                  {groupName}
                </h2>
                <span className="font-mono-num text-xs text-[#5A6170]">
                  {items.length}
                </span>
              </div>
              <div className="space-y-2">
                {items.map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#22262E] bg-[#121418] px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-[#F4F5F7]">
                          {ex.name}
                        </span>
                        {ex.isCustom && (
                          <span className="rounded border border-[#CCFF00]/40 bg-[#CCFF00]/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#CCFF00]">
                            Custom
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#8E95A2]">{ex.equipment}</div>
                    </div>

                    {ex.best1RM > 0 ? (
                      <div className="shrink-0 text-right">
                        <div className="font-mono-num flex items-center justify-end gap-1 text-xs font-bold text-[#F4F5F7]">
                          <Trophy className="h-3 w-3 text-[#CCFF00]" />
                          <span>
                            {formatWeight(ex.best1RM, unit)} {unit}
                          </span>
                        </div>
                        <div className="text-[10px] uppercase tracking-wider text-[#5A6170]">
                          Est. 1RM
                        </div>
                      </div>
                    ) : (
                      <span className="text-[11px] text-[#5A6170]">No logs</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create Custom Exercise"
        >
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-t-2xl border border-[#22262E] bg-[#121418] p-4 sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#22262E] pb-3">
              <h2 className="font-display text-xl font-bold uppercase text-[#F4F5F7]">
                New Exercise
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#22262E] bg-[#191C22] text-[#8E95A2]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <p className="mt-3 rounded-lg bg-[#FF453A]/15 px-3 py-2 text-xs text-[#FF453A]">
                {error}
              </p>
            )}

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#8E95A2]">
                  Name
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Pendlay Row"
                  className="min-h-[44px] w-full rounded-lg border border-[#22262E] bg-[#191C22] px-3 text-sm text-[#F4F5F7] focus:border-[#CCFF00] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#8E95A2]">
                    Muscle Group
                  </label>
                  <select
                    value={newMuscle}
                    onChange={(e) => setNewMuscle(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-[#22262E] bg-[#191C22] px-3 text-sm text-[#F4F5F7]"
                  >
                    {MUSCLE_GROUPS.map((mg) => (
                      <option key={mg} value={mg}>
                        {mg}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#8E95A2]">
                    Equipment
                  </label>
                  <select
                    value={newEquip}
                    onChange={(e) => setNewEquip(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-[#22262E] bg-[#191C22] px-3 text-sm text-[#F4F5F7]"
                  >
                    {EQUIPMENT_OPTIONS.map((eq) => (
                      <option key={eq} value={eq}>
                        {eq}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[44px] flex-1 rounded-lg border border-[#22262E] bg-[#191C22] text-sm font-semibold text-[#F4F5F7]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] flex-1 rounded-lg bg-[#CCFF00] text-sm font-bold uppercase tracking-wider text-[#0A0B0D] disabled:opacity-50"
              >
                {saving ? "Adding..." : "Create"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
