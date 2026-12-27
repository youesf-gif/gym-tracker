"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
    ArrowLeft,
    ArrowLeftRight,
    Check,
    Disc,
    Minus,
    Plus,
    StickyNote,
    Trash2,
    Trophy,
} from "lucide-react";
import { AppShell } from "./AppShell";
import { UnitToggle } from "./UnitToggle";
import { useUnit } from "./UnitProvider";
import { useSync } from "./SyncProvider";
import { RestTimerBar } from "./RestTimerBar";
import { PlateCalculatorModal } from "./PlateCalculatorModal";
import {
    ExercisePickerModal,
    type ExerciseOption,
} from "./ExercisePickerModal";
import {
    WorkoutSummaryModal,
    type WorkoutSummaryData,
} from "./WorkoutSummaryModal";
import {
    addExerciseToSession,
    addSetToWorkoutExercise,
    completeWorkoutSession,
    deleteWorkoutSet,
    getSessionDetail,
    listExercisesWithStats,
    swapWorkoutExercise,
    updateWorkoutSet,
    type SessionDetailExercise,
} from "@/lib/local-repo";
import { calculateSessionVolumeKg, type SetType } from "@/lib/fitness";
import {
    displayToKg,
    formatNumberClean,
    formatVolume,
    formatWeight,
    kgToDisplay,
    stepWeightKg,
} from "@/lib/units";
import {
    computeExerciseSetDisplay,
    formatStepperSetLabel,
    parseRepsDraft,
    parseWeightDraftToKg,
    resolveNewSetDefaults,
    sanitizeRepsDraft,
    sanitizeWeightDraft,
} from "@/lib/workout-logger";
import { unlockAudio } from "@/lib/audio";

type WorkoutSetItem = SessionDetailExercise["sets"][number];

const SET_TYPE_OPTIONS: Array<{
    type: SetType;
    label: string;
    badge: string;
    badgeClass: string;
}> = [
    {
        type: "NORMAL",
        label: "Normal",
        badge: "#",
        badgeClass: "border-[#22262E] bg-[#121418] text-[#F4F5F7]",
    },
    {
        type: "WARMUP",
        label: "Warm-up",
        badge: "W",
        badgeClass: "border-[#5A6170]/40 bg-[#191C22] text-[#8E95A2]",
    },
    {
        type: "DROP",
        label: "Drop Set",
        badge: "D",
        badgeClass: "border-[#0A84FF]/50 bg-[#0A84FF]/15 text-[#0A84FF]",
    },
    {
        type: "FAILURE",
        label: "Failure",
        badge: "F",
        badgeClass: "border-[#FF9F0A]/50 bg-[#FF9F0A]/15 text-[#FF9F0A]",
    },
];

function formatElapsed(sec: number): string {
    const safe = Math.max(0, sec);
    const hrs = Math.floor(safe / 3600);
    const mins = Math.floor((safe % 3600) / 60);
    const rem = safe % 60;
    if (hrs > 0) {
        return `${hrs}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function ActiveWorkoutClient({ sessionId }: { sessionId: string }) {
    const router = useRouter();
    const pathname = usePathname();
    const params = useParams<{ id?: string }>();
    const { unit } = useUnit();
    const { dbReady, notifyWorkoutFinished } = useSync();

    const pathMatch = pathname?.match(/^\/workout\/([^/?#]+)/);
    const effectiveSessionId =
        pathMatch?.[1] && pathMatch[1] !== "offline"
            ? decodeURIComponent(pathMatch[1])
            : params?.id && params.id !== "offline"
              ? params.id
              : sessionId;

    const detail = useLiveQuery(
        () =>
            !dbReady || effectiveSessionId === "offline"
                ? Promise.resolve(undefined)
                : getSessionDetail(effectiveSessionId),
        [dbReady, effectiveSessionId],
        undefined,
    );

    const allExercises = useLiveQuery(
        () => (dbReady ? listExercisesWithStats() : Promise.resolve([])),
        [dbReady],
        [],
    );

    const session = detail?.session ?? null;
    const prevByExercise = detail?.previousByExerciseId ?? {};

    const [elapsedSec, setElapsedSec] = useState(0);
    const [focusedSetId, setFocusedSetId] = useState<string | null>(null);
    const [openSetTypePopoverId, setOpenSetTypePopoverId] = useState<
        string | null
    >(null);
    const [weightDrafts, setWeightDrafts] = useState<Record<string, string>>(
        {},
    );
    const [repsDrafts, setRepsDrafts] = useState<Record<string, string>>({});

    const debounceTimersRef = useRef<Record<string, number>>({});
    const pendingPatchPayloadRef = useRef<
        Record<string, Partial<{ weightKg: number; reps: number }>>
    >({});

    // Rest timer state
    const [restRemaining, setRestRemaining] = useState(0);
    const [restTotal, setRestTotal] = useState(0);
    const [restExerciseName, setRestExerciseName] = useState<
        string | undefined
    >(undefined);

    // Modals
    const [plateCalcState, setPlateCalcState] = useState<{
        open: boolean;
        setId: string | null;
        initialDisplayWeight: number;
    }>({ open: false, setId: null, initialDisplayWeight: 60 });

    const [pickerState, setPickerState] = useState<{
        open: boolean;
        mode: "add" | "swap";
        workoutExerciseId?: string;
        excludeExerciseId?: string;
    }>({ open: false, mode: "add" });

    const [finishing, setFinishing] = useState(false);
    const [summaryData, setSummaryData] = useState<WorkoutSummaryData | null>(
        null,
    );

    // Sync elapsedSec when session loads
    useEffect(() => {
        if (!session?.startedAt) return;
        const diff = Math.max(
            0,
            Math.floor(
                (Date.now() - new Date(session.startedAt).getTime()) / 1000,
            ),
        );
        setElapsedSec(diff);
    }, [session?.id, session?.startedAt]);

    // Clear local weight drafts when switching display unit (kg <-> lbs)
    useEffect(() => {
        setWeightDrafts({});
    }, [unit]);

    // Close set-type popover on outside tap or Escape
    useEffect(() => {
        if (!openSetTypePopoverId) return;
        const handlePointerDown = (e: PointerEvent) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('[data-set-popover="true"]')) return;
            setOpenSetTypePopoverId(null);
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setOpenSetTypePopoverId(null);
            }
        };
        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [openSetTypePopoverId]);

    // Clear pending debounce timers on unmount
    useEffect(() => {
        const timers = debounceTimersRef.current;
        return () => {
            for (const id of Object.values(timers)) {
                window.clearTimeout(id);
            }
        };
    }, []);

    // Live elapsed workout timer
    useEffect(() => {
        if (!session || session.completedAt) return;
        const id = window.setInterval(() => {
            setElapsedSec((prev) => prev + 1);
        }, 1000);
        return () => window.clearInterval(id);
    }, [session]);

    // Live rest timer countdown
    useEffect(() => {
        if (restTotal <= 0 || restRemaining <= 0) return;
        const id = window.setInterval(() => {
            setRestRemaining((prev) => Math.max(0, prev - 1));
        }, 1000);
        return () => window.clearInterval(id);
    }, [restTotal, restRemaining]);

    const liveVolumeKg = useMemo(() => {
        if (!session) return 0;
        const allSets = session.exercises.flatMap((e) =>
            e.sets.map((s) => ({
                weightKg: s.weightKg,
                reps: s.reps,
                setType: s.setType,
                completed: s.completed,
            })),
        );
        return calculateSessionVolumeKg(allSets);
    }, [session]);

    const flushPendingSetPatch = useCallback(
        async (setId: string) => {
            const timerId = debounceTimersRef.current[setId];
            if (timerId !== undefined) {
                window.clearTimeout(timerId);
                delete debounceTimersRef.current[setId];
            }
            const pending = pendingPatchPayloadRef.current[setId];
            if (pending && Object.keys(pending).length > 0) {
                delete pendingPatchPayloadRef.current[setId];
                await updateWorkoutSet(effectiveSessionId, setId, pending);
            }
        },
        [effectiveSessionId],
    );

    const scheduleSetPatch = useCallback(
        (
            setId: string,
            partial: Partial<{ weightKg: number; reps: number }>,
        ) => {
            pendingPatchPayloadRef.current[setId] = {
                ...pendingPatchPayloadRef.current[setId],
                ...partial,
            };
            const existingTimer = debounceTimersRef.current[setId];
            if (existingTimer !== undefined) {
                window.clearTimeout(existingTimer);
            }
            debounceTimersRef.current[setId] = window.setTimeout(() => {
                delete debounceTimersRef.current[setId];
                void flushPendingSetPatch(setId);
            }, 150);
        },
        [flushPendingSetPatch],
    );

    const handleSelectSetType = (
        setItem: WorkoutSetItem,
        nextType: SetType,
    ) => {
        setOpenSetTypePopoverId(null);
        setFocusedSetId(setItem.id);
        if (setItem.setType === nextType) return;
        void updateWorkoutSet(effectiveSessionId, setItem.id, {
            setType: nextType,
        });
    };

    const handleToggleComplete = async (
        we: SessionDetailExercise,
        setItem: WorkoutSetItem,
    ) => {
        unlockAudio();
        await flushPendingSetPatch(setItem.id);
        const nextCompleted = !setItem.completed;
        setFocusedSetId(setItem.id);

        if (nextCompleted) {
            setRestTotal(we.restSeconds);
            setRestRemaining(we.restSeconds);
            setRestExerciseName(we.exercise.name);
        }

        await updateWorkoutSet(effectiveSessionId, setItem.id, {
            completed: nextCompleted,
        });
    };

    const handleStepWeight = (
        setItem: WorkoutSetItem,
        deltaDisplay: number,
    ) => {
        const timerId = debounceTimersRef.current[setItem.id];
        if (timerId !== undefined) {
            window.clearTimeout(timerId);
            delete debounceTimersRef.current[setItem.id];
        }
        if (pendingPatchPayloadRef.current[setItem.id]) {
            delete pendingPatchPayloadRef.current[setItem.id].weightKg;
            if (
                Object.keys(pendingPatchPayloadRef.current[setItem.id])
                    .length === 0
            ) {
                delete pendingPatchPayloadRef.current[setItem.id];
            }
        }
        setWeightDrafts((prev) => {
            if (!(setItem.id in prev)) return prev;
            const next = { ...prev };
            delete next[setItem.id];
            return next;
        });

        const nextKg = stepWeightKg(setItem.weightKg, deltaDisplay, unit);
        void updateWorkoutSet(effectiveSessionId, setItem.id, {
            weightKg: nextKg,
        });
    };

    const handleWeightChange = (setItem: WorkoutSetItem, raw: string) => {
        if (!sanitizeWeightDraft(raw)) return;
        const nextKg = parseWeightDraftToKg(raw, unit);
        if (nextKg === null) return;

        setWeightDrafts((prev) => ({ ...prev, [setItem.id]: raw }));
        scheduleSetPatch(setItem.id, { weightKg: nextKg });
    };

    const handleWeightBlur = (setItem: WorkoutSetItem) => {
        setWeightDrafts((prev) => {
            if (!(setItem.id in prev)) return prev;
            const next = { ...prev };
            delete next[setItem.id];
            return next;
        });
        void flushPendingSetPatch(setItem.id);
    };

    const handleRepsChange = (setItem: WorkoutSetItem, raw: string) => {
        if (!sanitizeRepsDraft(raw)) return;
        const nextReps = parseRepsDraft(raw);
        if (nextReps === null) return;

        setRepsDrafts((prev) => ({ ...prev, [setItem.id]: raw }));
        scheduleSetPatch(setItem.id, { reps: nextReps });
    };

    const handleRepsBlur = (setItem: WorkoutSetItem) => {
        setRepsDrafts((prev) => {
            if (!(setItem.id in prev)) return prev;
            const next = { ...prev };
            delete next[setItem.id];
            return next;
        });
        void flushPendingSetPatch(setItem.id);
    };

    const handleAddSet = async (workoutExercise: SessionDetailExercise) => {
        for (const s of workoutExercise.sets) {
            await flushPendingSetPatch(s.id);
        }

        const prevSets = prevByExercise[workoutExercise.exerciseId] ?? [];
        const defaults = resolveNewSetDefaults(workoutExercise.sets, prevSets);
        const created = await addSetToWorkoutExercise(
            workoutExercise.id,
            defaults,
        );
        setFocusedSetId(created.id);
        setOpenSetTypePopoverId(null);
    };

    const handleDeleteSet = async (
        workoutExercise: SessionDetailExercise,
        setId: string,
    ) => {
        const timerId = debounceTimersRef.current[setId];
        if (timerId !== undefined) {
            window.clearTimeout(timerId);
            delete debounceTimersRef.current[setId];
        }
        delete pendingPatchPayloadRef.current[setId];
        setWeightDrafts((prev) => {
            if (!(setId in prev)) return prev;
            const next = { ...prev };
            delete next[setId];
            return next;
        });
        setRepsDrafts((prev) => {
            if (!(setId in prev)) return prev;
            const next = { ...prev };
            delete next[setId];
            return next;
        });
        if (openSetTypePopoverId === setId) {
            setOpenSetTypePopoverId(null);
        }

        if (focusedSetId === setId) {
            const deletedIdx = workoutExercise.sets.findIndex(
                (s) => s.id === setId,
            );
            const remaining = workoutExercise.sets.filter(
                (s) => s.id !== setId,
            );
            const fallback =
                remaining[Math.max(0, deletedIdx - 1)] ?? remaining[0] ?? null;
            setFocusedSetId(fallback?.id ?? null);
        }

        await deleteWorkoutSet(setId);
    };

    const handlePickerSelect = async (exercise: ExerciseOption) => {
        if (pickerState.mode === "add") {
            await addExerciseToSession(effectiveSessionId, {
                exerciseId: exercise.id,
            });
            return;
        }

        if (pickerState.mode === "swap" && pickerState.workoutExerciseId) {
            await swapWorkoutExercise(
                pickerState.workoutExerciseId,
                exercise.id,
            );
        }
    };

    const handleFinishWorkout = async () => {
        if (!session || finishing) return;
        setFinishing(true);
        try {
            for (const we of session.exercises) {
                for (const s of we.sets) {
                    await flushPendingSetPatch(s.id);
                }
            }
            const data = await completeWorkoutSession(effectiveSessionId, {
                durationSec: Math.max(60, elapsedSec),
            });
            setRestTotal(0);
            setRestRemaining(0);
            setSummaryData(data.summary);
            notifyWorkoutFinished();
        } catch (err) {
            console.error(err);
        } finally {
            setFinishing(false);
        }
    };

    const headerRight = (
        <div className="flex items-center gap-2">
            <UnitToggle />
            <button
                type="button"
                disabled={finishing || !session}
                onClick={handleFinishWorkout}
                className="min-h-11 rounded-lg bg-[#CCFF00] px-3.5 text-xs font-bold uppercase tracking-wider text-[#0A0B0D] disabled:opacity-50"
            >
                {finishing ? "Saving..." : "Finish"}
            </button>
        </div>
    );

    const loading = !dbReady || detail === undefined;
    const notFound = dbReady && detail === null;

    return (
        <AppShell
            title={session?.name ?? "Workout"}
            subtitle={
                session
                    ? `${formatElapsed(elapsedSec)} · ${formatVolume(liveVolumeKg, unit)}`
                    : notFound
                      ? "Session not found"
                      : "Loading..."
            }
            headerRight={headerRight}
            hideBottomNav
            bottomSlot={
                <RestTimerBar
                    remainingSec={restRemaining}
                    totalSec={restTotal}
                    exerciseName={restExerciseName}
                    onAdjust={(delta) => {
                        setRestRemaining((prev) => Math.max(0, prev + delta));
                        if (delta > 0) {
                            setRestTotal((prev) =>
                                Math.max(prev, restRemaining + delta),
                            );
                        }
                    }}
                    onSkip={() => {
                        setRestTotal(0);
                        setRestRemaining(0);
                    }}
                />
            }
        >
            {loading ? (
                <div className="space-y-4">
                    {[1, 2].map((i) => (
                        <div
                            key={i}
                            className="h-56 animate-pulse rounded-xl border border-[#22262E] bg-[#121418]"
                        />
                    ))}
                </div>
            ) : notFound || !session ? (
                <div className="rounded-xl border border-[#22262E] bg-[#121418] p-6 text-center">
                    <p className="text-sm text-[#8E95A2]">
                        This workout session could not be found locally.
                    </p>
                    <button
                        type="button"
                        onClick={() => router.push("/")}
                        className="mt-4 min-h-11 rounded-lg bg-[#CCFF00] px-4 text-xs font-bold uppercase tracking-wider text-[#0A0B0D]"
                    >
                        Back to Routines
                    </button>
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Top Utility Bar */}
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#22262E] bg-[#121418] px-3 py-2">
                        <button
                            type="button"
                            onClick={() => router.push("/")}
                            className="flex min-h-11 items-center gap-1.5 text-xs font-semibold text-[#8E95A2] hover:text-[#F4F5F7]"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            <span>Routines</span>
                        </button>
                        <div className="flex items-center gap-4 text-right">
                            <div>
                                <div className="text-[10px] uppercase tracking-wider text-[#5A6170]">
                                    Elapsed
                                </div>
                                <div className="font-mono-num text-sm font-bold text-[#F4F5F7]">
                                    {formatElapsed(elapsedSec)}
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] uppercase tracking-wider text-[#5A6170]">
                                    Volume
                                </div>
                                <div className="font-mono-num text-sm font-bold text-[#CCFF00]">
                                    {formatVolume(liveVolumeKg, unit)}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Exercise Cards */}
                    {session.exercises.map((we) => {
                        const prevSets = prevByExercise[we.exerciseId] ?? [];
                        const setDisplays = computeExerciseSetDisplay(
                            we.sets,
                            prevSets,
                        );
                        const displayById = new Map(
                            setDisplays.map((d) => [d.setId, d]),
                        );
                        const focusedSet =
                            we.sets.find((s) => s.id === focusedSetId) ??
                            we.sets[0];
                        const focusedMeta = focusedSet
                            ? displayById.get(focusedSet.id)
                            : undefined;

                        return (
                            <section
                                key={we.id}
                                className="rounded-xl border border-[#22262E] bg-[#121418] p-3.5"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="font-display text-xl font-bold uppercase leading-tight text-[#F4F5F7]">
                                                {we.exercise.name}
                                            </h2>
                                            {we.originalExercise && (
                                                <span className="rounded border border-[#FF9F0A]/40 bg-[#FF9F0A]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FF9F0A]">
                                                    Swapped
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-[#8E95A2]">
                                            {we.exercise.muscleGroup} ·{" "}
                                            {we.exercise.equipment} ·{" "}
                                            <span className="font-mono-num">
                                                {we.restSeconds}s rest
                                            </span>
                                        </p>
                                    </div>

                                    <div className="flex shrink-0 items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const targetSet = focusedSet;
                                                setPlateCalcState({
                                                    open: true,
                                                    setId:
                                                        targetSet?.id ?? null,
                                                    initialDisplayWeight:
                                                        targetSet
                                                            ? kgToDisplay(
                                                                  targetSet.weightKg,
                                                                  unit,
                                                              )
                                                            : unit === "kg"
                                                              ? 60
                                                              : 135,
                                                });
                                            }}
                                            aria-label={`Plate calculator for ${we.exercise.name}`}
                                            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#22262E] bg-[#191C22] text-[#8E95A2] hover:text-[#CCFF00]"
                                        >
                                            <Disc className="h-4 w-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setPickerState({
                                                    open: true,
                                                    mode: "swap",
                                                    workoutExerciseId: we.id,
                                                    excludeExerciseId:
                                                        we.exerciseId,
                                                })
                                            }
                                            aria-label={`Swap ${we.exercise.name}`}
                                            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#22262E] bg-[#191C22] text-[#8E95A2] hover:text-[#CCFF00]"
                                        >
                                            <ArrowLeftRight className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>

                                {/* Pinned Note */}
                                {we.pinnedNote && (
                                    <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#CCFF00]/25 bg-[#CCFF00]/5 px-2.5 py-2 text-xs text-[#F4F5F7]">
                                        <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#CCFF00]" />
                                        <span>{we.pinnedNote}</span>
                                    </div>
                                )}

                                {/* Quick Stepper Bar for Focused Set */}
                                {focusedSet && (
                                    <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-[#22262E] bg-[#0A0B0D] px-2.5 py-1.5">
                                        <span className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[#8E95A2]">
                                            {formatStepperSetLabel(
                                                focusedSet.setType,
                                                focusedMeta?.workingSetNumber ??
                                                    null,
                                                focusedMeta?.warmupNumber ??
                                                    null,
                                            )}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleStepWeight(
                                                        focusedSet,
                                                        -2.5,
                                                    )
                                                }
                                                className="font-mono-num flex min-h-9 items-center gap-0.5 rounded border border-[#22262E] bg-[#191C22] px-2.5 text-xs font-bold text-[#F4F5F7] active:bg-[#22262E]"
                                            >
                                                <Minus className="h-3 w-3" />
                                                2.5
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleStepWeight(
                                                        focusedSet,
                                                        2.5,
                                                    )
                                                }
                                                className="font-mono-num flex min-h-9 items-center gap-0.5 rounded border border-[#22262E] bg-[#191C22] px-2.5 text-xs font-bold text-[#CCFF00] active:bg-[#22262E]"
                                            >
                                                <Plus className="h-3 w-3" />
                                                2.5
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Column Headers */}
                                <div className="mt-3 grid grid-cols-[40px_1fr_70px_56px_44px] items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[#5A6170]">
                                    <span className="text-center">Set</span>
                                    <span>Previous</span>
                                    <span className="text-center">{unit}</span>
                                    <span className="text-center">Reps</span>
                                    <span className="text-center">Log</span>
                                </div>

                                {/* Sets */}
                                <div className="mt-1.5 space-y-1.5">
                                    {we.sets.map((s) => {
                                        const meta = displayById.get(s.id);
                                        const prev = meta?.previous ?? null;
                                        const isWarmup = s.setType === "WARMUP";
                                        const hasPR =
                                            s.isWeightPR ||
                                            s.is1RMPR ||
                                            s.isVolumePR;
                                        const badgeLabel =
                                            meta?.badgeLabel ??
                                            String(s.setNumber);
                                        const isPopoverOpen =
                                            openSetTypePopoverId === s.id;
                                        const isFocused = focusedSetId === s.id;

                                        const badgeStyle =
                                            s.setType === "WARMUP"
                                                ? "border-[#5A6170]/40 bg-[#191C22] text-[#8E95A2]"
                                                : s.setType === "DROP"
                                                  ? "border-[#0A84FF]/50 bg-[#0A84FF]/15 text-[#0A84FF]"
                                                  : s.setType === "FAILURE"
                                                    ? "border-[#FF9F0A]/50 bg-[#FF9F0A]/15 text-[#FF9F0A]"
                                                    : "border-[#22262E] bg-[#191C22] text-[#F4F5F7]";

                                        const weightDisplayValue =
                                            s.id in weightDrafts
                                                ? weightDrafts[s.id]
                                                : s.weightKg > 0
                                                  ? formatNumberClean(
                                                        kgToDisplay(
                                                            s.weightKg,
                                                            unit,
                                                        ),
                                                    )
                                                  : "";
                                        const repsDisplayValue =
                                            s.id in repsDrafts
                                                ? repsDrafts[s.id]
                                                : s.reps > 0
                                                  ? String(s.reps)
                                                  : "";

                                        return (
                                            <div
                                                key={s.id}
                                                className="space-y-1"
                                            >
                                                <div
                                                    onClick={() => {
                                                        setFocusedSetId(s.id);
                                                        if (
                                                            openSetTypePopoverId
                                                        ) {
                                                            setOpenSetTypePopoverId(
                                                                null,
                                                            );
                                                        }
                                                    }}
                                                    data-testid={`set-row-${s.id}`}
                                                    data-focused={
                                                        isFocused
                                                            ? "true"
                                                            : "false"
                                                    }
                                                    className={`grid grid-cols-[40px_1fr_70px_56px_44px] items-center gap-1.5 rounded-lg border p-1 transition-colors ${
                                                        s.completed
                                                            ? isFocused
                                                                ? "border-[#CCFF00]/70 bg-[#CCFF00]/10"
                                                                : "border-[#CCFF00]/30 bg-[#CCFF00]/5"
                                                            : isFocused
                                                              ? "border-[#CCFF00]/60 bg-[#0A0B0D]"
                                                              : "border-transparent bg-[#0A0B0D]"
                                                    }`}
                                                >
                                                    <div
                                                        className="relative"
                                                        data-set-popover="true"
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setFocusedSetId(
                                                                    s.id,
                                                                );
                                                                setOpenSetTypePopoverId(
                                                                    (curr) =>
                                                                        curr ===
                                                                        s.id
                                                                            ? null
                                                                            : s.id,
                                                                );
                                                            }}
                                                            aria-label={`Set ${badgeLabel} type ${s.setType}`}
                                                            aria-expanded={
                                                                isPopoverOpen
                                                            }
                                                            className={`font-mono-num flex min-h-11 w-full items-center justify-center rounded-md border text-xs font-bold ${badgeStyle}`}
                                                        >
                                                            {badgeLabel}
                                                        </button>

                                                        {isPopoverOpen && (
                                                            <div
                                                                role="menu"
                                                                aria-label="Select set type"
                                                                className="absolute left-0 top-full z-30 mt-1.5 w-44 rounded-xl border border-[#22262E] bg-[#191C22] p-1.5 shadow-2xl"
                                                            >
                                                                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#5A6170]">
                                                                    Set Type
                                                                </div>
                                                                {SET_TYPE_OPTIONS.map(
                                                                    (opt) => {
                                                                        const selected =
                                                                            s.setType ===
                                                                            opt.type;
                                                                        return (
                                                                            <button
                                                                                key={
                                                                                    opt.type
                                                                                }
                                                                                type="button"
                                                                                role="menuitemradio"
                                                                                aria-checked={
                                                                                    selected
                                                                                }
                                                                                onClick={(
                                                                                    e,
                                                                                ) => {
                                                                                    e.stopPropagation();
                                                                                    handleSelectSetType(
                                                                                        s,
                                                                                        opt.type,
                                                                                    );
                                                                                }}
                                                                                className={`flex min-h-9.5 w-full items-center justify-between rounded-lg px-2 text-xs font-semibold transition-colors ${
                                                                                    selected
                                                                                        ? "bg-[#CCFF00]/15 text-[#CCFF00]"
                                                                                        : "text-[#F4F5F7] hover:bg-[#22262E]"
                                                                                }`}
                                                                            >
                                                                                <span className="flex items-center gap-2">
                                                                                    <span
                                                                                        className={`font-mono-num inline-flex h-6 w-6 items-center justify-center rounded border text-[11px] font-bold ${opt.badgeClass}`}
                                                                                    >
                                                                                        {
                                                                                            opt.badge
                                                                                        }
                                                                                    </span>
                                                                                    <span>
                                                                                        {
                                                                                            opt.label
                                                                                        }
                                                                                    </span>
                                                                                </span>
                                                                                {selected && (
                                                                                    <Check className="h-3.5 w-3.5 text-[#CCFF00]" />
                                                                                )}
                                                                            </button>
                                                                        );
                                                                    },
                                                                )}

                                                                {we.sets
                                                                    .length >
                                                                    1 && (
                                                                    <>
                                                                        <div className="my-1 border-t border-[#22262E]" />
                                                                        <button
                                                                            type="button"
                                                                            role="menuitem"
                                                                            onClick={(
                                                                                e,
                                                                            ) => {
                                                                                e.stopPropagation();
                                                                                void handleDeleteSet(
                                                                                    we,
                                                                                    s.id,
                                                                                );
                                                                            }}
                                                                            className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-xs font-semibold text-[#FF453A] hover:bg-[#FF453A]/10"
                                                                        >
                                                                            <Trash2 className="h-3.5 w-3.5" />
                                                                            <span>
                                                                                Delete
                                                                                Set
                                                                            </span>
                                                                        </button>
                                                                    </>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="font-mono-num whitespace-nowrap px-0.5 text-[11px] text-[#8E95A2]">
                                                        {prev
                                                            ? `${formatWeight(prev.weightKg, unit)} × ${prev.reps}`
                                                            : "—"}
                                                    </div>

                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        aria-label={`Set ${badgeLabel} weight in ${unit}`}
                                                        value={
                                                            weightDisplayValue
                                                        }
                                                        placeholder="0"
                                                        onFocus={() =>
                                                            setFocusedSetId(
                                                                s.id,
                                                            )
                                                        }
                                                        onChange={(e) =>
                                                            handleWeightChange(
                                                                s,
                                                                e.target.value,
                                                            )
                                                        }
                                                        onBlur={() =>
                                                            handleWeightBlur(s)
                                                        }
                                                        className="font-mono-num min-h-11 w-full rounded-md border border-[#22262E] bg-[#191C22] px-1 text-center text-sm font-bold text-[#F4F5F7] focus:border-[#CCFF00] focus:outline-none"
                                                    />

                                                    <input
                                                        type="text"
                                                        inputMode="numeric"
                                                        aria-label={`Set ${badgeLabel} reps`}
                                                        value={repsDisplayValue}
                                                        placeholder="0"
                                                        onFocus={() =>
                                                            setFocusedSetId(
                                                                s.id,
                                                            )
                                                        }
                                                        onChange={(e) =>
                                                            handleRepsChange(
                                                                s,
                                                                e.target.value,
                                                            )
                                                        }
                                                        onBlur={() =>
                                                            handleRepsBlur(s)
                                                        }
                                                        className="font-mono-num min-h-[44px] w-full rounded-md border border-[#22262E] bg-[#191C22] px-1 text-center text-sm font-bold text-[#F4F5F7] focus:border-[#CCFF00] focus:outline-none"
                                                    />

                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            void handleToggleComplete(
                                                                we,
                                                                s,
                                                            );
                                                        }}
                                                        aria-label={`Complete set ${badgeLabel}`}
                                                        aria-pressed={
                                                            s.completed
                                                        }
                                                        className={`flex min-h-[44px] w-full items-center justify-center rounded-md border transition-colors ${
                                                            s.completed
                                                                ? "border-[#CCFF00] bg-[#CCFF00] text-[#0A0B0D]"
                                                                : "border-[#22262E] bg-[#191C22] text-[#5A6170] hover:text-[#F4F5F7]"
                                                        }`}
                                                    >
                                                        <Check
                                                            className="h-5 w-5"
                                                            strokeWidth={2.75}
                                                        />
                                                    </button>
                                                </div>

                                                {/* PR / Warmup Meta Row */}
                                                {(hasPR ||
                                                    (s.completed &&
                                                        isWarmup)) && (
                                                    <div className="flex items-center justify-between px-2 text-[10px]">
                                                        {hasPR ? (
                                                            <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[#CCFF00]">
                                                                <Trophy className="h-3 w-3" />
                                                                {[
                                                                    s.isWeightPR &&
                                                                        "Weight PR",
                                                                    s.is1RMPR &&
                                                                        "1RM PR",
                                                                    s.isVolumePR &&
                                                                        "Vol PR",
                                                                ]
                                                                    .filter(
                                                                        Boolean,
                                                                    )
                                                                    .join(
                                                                        " · ",
                                                                    )}
                                                            </span>
                                                        ) : (
                                                            <span className="uppercase tracking-wider text-[#5A6170]">
                                                                Warm-up
                                                                (excluded from
                                                                volume &amp;
                                                                PRs)
                                                            </span>
                                                        )}
                                                        {we.sets.length > 1 && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    void handleDeleteSet(
                                                                        we,
                                                                        s.id,
                                                                    )
                                                                }
                                                                className="text-[#5A6170] hover:text-[#FF453A]"
                                                            >
                                                                Remove
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Add / Remove Set Footer */}
                                <div className="mt-3 flex items-center justify-between gap-2">
                                    <button
                                        type="button"
                                        onClick={() => void handleAddSet(we)}
                                        className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#22262E] bg-[#191C22] text-xs font-bold uppercase tracking-wider text-[#F4F5F7] hover:border-[#CCFF00]/50"
                                    >
                                        <Plus className="h-3.5 w-3.5 text-[#CCFF00]" />
                                        Add Set
                                    </button>
                                    {we.sets.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                void handleDeleteSet(
                                                    we,
                                                    we.sets[we.sets.length - 1]
                                                        .id,
                                                )
                                            }
                                            aria-label="Remove last set"
                                            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#22262E] bg-[#191C22] text-[#8E95A2] hover:text-[#FF453A]"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    )}
                                </div>
                            </section>
                        );
                    })}

                    <button
                        type="button"
                        onClick={() =>
                            setPickerState({ open: true, mode: "add" })
                        }
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#22262E] bg-[#121418] text-xs font-bold uppercase tracking-wider text-[#CCFF00]"
                    >
                        <Plus className="h-4 w-4" />
                        Add Exercise to Workout
                    </button>
                </div>
            )}

            <PlateCalculatorModal
                key={
                    plateCalcState.open
                        ? `${plateCalcState.setId}-${plateCalcState.initialDisplayWeight}-${unit}`
                        : "closed"
                }
                open={plateCalcState.open}
                onClose={() =>
                    setPlateCalcState((prev) => ({ ...prev, open: false }))
                }
                initialTargetWeight={plateCalcState.initialDisplayWeight}
                unit={unit}
                onApplyWeight={
                    plateCalcState.setId
                        ? (displayVal) => {
                              const targetSetId = plateCalcState.setId!;
                              const timerId =
                                  debounceTimersRef.current[targetSetId];
                              if (timerId !== undefined) {
                                  window.clearTimeout(timerId);
                                  delete debounceTimersRef.current[targetSetId];
                              }
                              if (pendingPatchPayloadRef.current[targetSetId]) {
                                  delete pendingPatchPayloadRef.current[
                                      targetSetId
                                  ].weightKg;
                              }
                              setWeightDrafts((prev) => {
                                  if (!(targetSetId in prev)) return prev;
                                  const next = { ...prev };
                                  delete next[targetSetId];
                                  return next;
                              });

                              const nextKg = displayToKg(displayVal, unit);
                              void updateWorkoutSet(
                                  effectiveSessionId,
                                  targetSetId,
                                  {
                                      weightKg: nextKg,
                                  },
                              );
                          }
                        : undefined
                }
            />

            <ExercisePickerModal
                open={pickerState.open}
                title={
                    pickerState.mode === "swap"
                        ? "Swap Exercise (This Session)"
                        : "Add Exercise"
                }
                exercises={allExercises}
                excludeExerciseId={pickerState.excludeExerciseId}
                onSelect={handlePickerSelect}
                onClose={() =>
                    setPickerState((prev) => ({ ...prev, open: false }))
                }
            />

            <WorkoutSummaryModal
                open={summaryData !== null}
                summary={summaryData}
                unit={unit}
                onDone={() => router.push("/history")}
            />
        </AppShell>
    );
}
