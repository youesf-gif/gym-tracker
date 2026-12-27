"use client";

import { Trophy, TrendingUp, TrendingDown, CheckCircle2 } from "lucide-react";
import {
    formatSignedVolumeDelta,
    formatVolume,
    formatWeight,
    type WeightUnit,
} from "@/lib/units";

export interface WorkoutSummaryData {
    sessionName: string;
    totalVolumeKg: number;
    previousRoutineVolumeKg: number | null;
    volumeDeltaKg: number | null;
    durationSec: number;
    workingSetsCount: number;
    prs: Array<{
        exerciseName: string;
        setNumber: number;
        weightKg: number;
        reps: number;
        estimated1RM: number | null;
        reasons: string[];
    }>;
}

interface WorkoutSummaryModalProps {
    open: boolean;
    summary: WorkoutSummaryData | null;
    unit: WeightUnit;
    onDone: () => void;
}

function formatDuration(sec: number): string {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${mins}m ${String(rem).padStart(2, "0")}s`;
}

export function WorkoutSummaryModal({
    open,
    summary,
    unit,
    onDone,
}: WorkoutSummaryModalProps) {
    if (!open || !summary) return null;

    const hasDelta = summary.volumeDeltaKg !== null;
    const isPositive = (summary.volumeDeltaKg ?? 0) >= 0;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Workout Complete Summary"
        >
            <div className="w-full max-w-md rounded-2xl border border-[#22262E] bg-[#121418] p-5 shadow-2xl">
                <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#CCFF00] text-[#0A0B0D]">
                        <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-widest text-[#CCFF00]">
                            Session Logged
                        </p>
                        <h2 className="font-display text-2xl font-bold uppercase leading-tight text-[#F4F5F7]">
                            {summary.sessionName}
                        </h2>
                    </div>
                </div>

                {/* Telemetry Grid */}
                <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-[#22262E] bg-[#0A0B0D] p-3.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8E95A2]">
                            Total Volume
                        </div>
                        <div className="font-mono-num mt-1 text-xl font-bold text-[#F4F5F7]">
                            {formatVolume(summary.totalVolumeKg, unit)}
                        </div>
                        {hasDelta ? (
                            <div
                                className={`font-mono-num mt-1 flex items-center gap-1 text-xs font-bold ${
                                    isPositive
                                        ? "text-[#CCFF00]"
                                        : "text-[#FF9F0A]"
                                }`}
                            >
                                {isPositive ? (
                                    <TrendingUp className="h-3.5 w-3.5" />
                                ) : (
                                    <TrendingDown className="h-3.5 w-3.5" />
                                )}
                                <span>
                                    {formatSignedVolumeDelta(
                                        summary.volumeDeltaKg!,
                                        unit,
                                    )}{" "}
                                    vs prev
                                </span>
                            </div>
                        ) : (
                            <div className="mt-1 text-[11px] text-[#5A6170]">
                                Baseline established
                            </div>
                        )}
                    </div>

                    <div className="rounded-xl border border-[#22262E] bg-[#0A0B0D] p-3.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8E95A2]">
                            Duration &amp; Sets
                        </div>
                        <div className="font-mono-num mt-1 text-xl font-bold text-[#F4F5F7]">
                            {formatDuration(summary.durationSec)}
                        </div>
                        <div className="font-mono-num mt-1 text-xs text-[#8E95A2]">
                            {summary.workingSetsCount} working sets
                        </div>
                    </div>
                </div>

                {/* PRs */}
                <div className="mt-4 rounded-xl border border-[#22262E] bg-[#0A0B0D] p-3.5">
                    <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#CCFF00]">
                            <Trophy className="h-4 w-4" />
                            Personal Records ({summary.prs.length})
                        </span>
                    </div>

                    {summary.prs.length === 0 ? (
                        <p className="mt-2 text-xs text-[#8E95A2]">
                            Solid work logged. Progressive overload builds week
                            over week.
                        </p>
                    ) : (
                        <div className="mt-2.5 max-h-40 space-y-2 overflow-y-auto">
                            {summary.prs.map((pr, idx) => (
                                <div
                                    key={`${pr.exerciseName}-${idx}`}
                                    className="flex items-center justify-between rounded-lg border border-[#CCFF00]/30 bg-[#CCFF00]/10 px-3 py-2"
                                >
                                    <div>
                                        <div className="text-xs font-bold text-[#F4F5F7]">
                                            {pr.exerciseName}
                                        </div>
                                        <div className="font-mono-num text-[11px] text-[#8E95A2]">
                                            {formatWeight(pr.weightKg, unit)}{" "}
                                            {unit} × {pr.reps}
                                            {pr.estimated1RM
                                                ? ` · Est 1RM ${formatWeight(pr.estimated1RM, unit)} ${unit}`
                                                : ""}
                                        </div>
                                    </div>
                                    <span className="rounded bg-[#CCFF00] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#0A0B0D]">
                                        {pr.reasons.join(" · ")}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <button
                    type="button"
                    onClick={onDone}
                    className="mt-5 min-h-12 w-full rounded-xl bg-[#CCFF00] text-sm font-bold uppercase tracking-wider text-[#0A0B0D]"
                >
                    View History
                </button>
            </div>
        </div>
    );
}
