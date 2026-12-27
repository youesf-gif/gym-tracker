"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ChevronDown,
  ChevronUp,
  Trophy,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { useUnit } from "./UnitProvider";
import { useSync } from "./SyncProvider";
import { listCompletedSessionsWithDetails } from "@/lib/local-repo";
import {
  formatSignedVolumeDelta,
  formatVolume,
  formatWeight,
} from "@/lib/units";

function formatDuration(sec: number | null): string {
  if (!sec) return "—";
  const mins = Math.round(sec / 60);
  return `${mins}m`;
}

export function HistoryClient() {
  const { unit } = useUnit();
  const { dbReady } = useSync();
  const sessions = useLiveQuery(
    () =>
      dbReady
        ? listCompletedSessionsWithDetails()
        : Promise.resolve(undefined),
    [dbReady],
    undefined
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  if (!dbReady || sessions === undefined) {
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-xl border border-[#22262E] bg-[#121418]"
          />
        ))}
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#22262E] bg-[#121418] p-8 text-center text-sm text-[#8E95A2]">
        No completed workouts yet.
      </div>
    );
  }

  const effectiveExpandedId = hasInteracted
    ? expandedId
    : sessions[0]?.id ?? null;

  return (
    <div className="space-y-3">
      {sessions.map((s) => {
        const expanded = effectiveExpandedId === s.id;
        const hasDelta = s.volumeDeltaKg !== null;
        const isPos = (s.volumeDeltaKg ?? 0) >= 0;

        return (
          <article
            key={s.id}
            className="overflow-hidden rounded-xl border border-[#22262E] bg-[#121418]"
          >
            <button
              type="button"
              onClick={() => {
                setHasInteracted(true);
                setExpandedId(expanded ? null : s.id);
              }}
              className="flex min-h-[72px] w-full items-center justify-between gap-3 p-4 text-left"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h2 className="font-display truncate text-xl font-bold uppercase text-[#F4F5F7]">
                    {s.name}
                  </h2>
                  {s.prCount > 0 && (
                    <span className="font-mono-num inline-flex items-center gap-1 rounded bg-[#CCFF00] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#0A0B0D]">
                      <Trophy className="h-3 w-3" />
                      {s.prCount} PR
                    </span>
                  )}
                </div>

                <div className="font-mono-num mt-1 flex flex-wrap items-center gap-2 text-xs text-[#8E95A2]">
                  <span>
                    {new Date(s.completedAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                  <span>·</span>
                  <span>{formatDuration(s.durationSec)}</span>
                  <span>·</span>
                  <span>{s.workingSetCount} sets</span>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <div className="font-mono-num text-sm font-bold text-[#F4F5F7]">
                  {formatVolume(s.totalVolumeKg, unit)}
                </div>
                {hasDelta && (
                  <div
                    className={`font-mono-num mt-0.5 flex items-center justify-end gap-1 text-[11px] font-semibold ${
                      isPos ? "text-[#CCFF00]" : "text-[#FF9F0A]"
                    }`}
                  >
                    {isPos ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    <span>{formatSignedVolumeDelta(s.volumeDeltaKg!, unit)}</span>
                  </div>
                )}
              </div>

              <div className="shrink-0 text-[#8E95A2]">
                {expanded ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </div>
            </button>

            {expanded && (
              <div className="space-y-3 border-t border-[#22262E] bg-[#0A0B0D] p-4">
                {s.exercises.map((we) => (
                  <div key={we.id}>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#F4F5F7]">
                        {we.exercise.name}
                      </h3>
                      {we.originalExercise && (
                        <span className="text-[10px] font-semibold uppercase text-[#FF9F0A]">
                          Swapped from {we.originalExercise.name}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 space-y-1">
                      {we.sets
                        .filter((set) => set.completed)
                        .map((set) => {
                          const isPR =
                            set.isWeightPR || set.is1RMPR || set.isVolumePR;
                          return (
                            <div
                              key={set.id}
                              className="font-mono-num flex items-center justify-between rounded bg-[#121418] px-2.5 py-1.5 text-xs"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={`w-5 text-center font-bold ${
                                    set.setType === "WARMUP"
                                      ? "text-[#5A6170]"
                                      : "text-[#8E95A2]"
                                  }`}
                                >
                                  {set.setType === "WARMUP"
                                    ? "W"
                                    : set.setType === "DROP"
                                      ? "D"
                                      : set.setType === "FAILURE"
                                        ? "F"
                                        : set.setNumber}
                                </span>
                                <span className="font-semibold text-[#F4F5F7]">
                                  {formatWeight(set.weightKg, unit)} {unit} ×{" "}
                                  {set.reps}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {set.estimated1RM && set.setType !== "WARMUP" && (
                                  <span className="text-[11px] text-[#8E95A2]">
                                    1RM {formatWeight(set.estimated1RM, unit)}
                                  </span>
                                )}
                                {isPR && (
                                  <Trophy className="h-3.5 w-3.5 text-[#CCFF00]" />
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
