"use client";

import { useEffect, useRef } from "react";
import { Timer, SkipForward } from "lucide-react";
import { playRestCompleteBeep } from "@/lib/audio";

interface RestTimerBarProps {
  remainingSec: number;
  totalSec: number;
  exerciseName?: string;
  onAdjust: (deltaSec: number) => void;
  onSkip: () => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function RestTimerBar({
  remainingSec,
  totalSec,
  exerciseName,
  onAdjust,
  onSkip,
}: RestTimerBarProps) {
  const beepedRef = useRef(false);

  useEffect(() => {
    if (remainingSec === 0 && totalSec > 0 && !beepedRef.current) {
      beepedRef.current = true;
      playRestCompleteBeep();
    } else if (remainingSec > 0) {
      beepedRef.current = false;
    }
  }, [remainingSec, totalSec]);

  if (totalSec <= 0) return null;

  const progress = totalSec > 0 ? Math.max(0, Math.min(100, (remainingSec / totalSec) * 100)) : 0;
  const isDone = remainingSec === 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-24px)] max-w-[424px] -translate-x-1/2 overflow-hidden rounded-xl border border-[#22262E] bg-[#121418]/95 shadow-2xl backdrop-blur-md"
    >
      {/* Progress bar */}
      <div className="h-1 w-full bg-[#191C22]">
        <div
          className={`h-full transition-all duration-300 ${
            isDone ? "bg-[#CCFF00]" : "bg-[#CCFF00]"
          }`}
          style={{ width: `${isDone ? 100 : progress}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              isDone
                ? "bg-[#CCFF00] text-[#0A0B0D]"
                : "bg-[#191C22] text-[#CCFF00]"
            }`}
          >
            <Timer className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-mono-num text-xl font-bold leading-none text-[#F4F5F7]">
                {isDone ? "GO!" : formatClock(remainingSec)}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8E95A2]">
                {isDone ? "Rest Complete" : "Rest"}
              </span>
            </div>
            {exerciseName ? (
              <p className="mt-0.5 truncate text-[11px] text-[#8E95A2]">
                {exerciseName}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAdjust(-15)}
            className="font-mono-num min-h-[44px] min-w-[44px] rounded-lg border border-[#22262E] bg-[#191C22] px-2 text-xs font-bold text-[#F4F5F7] active:bg-[#22262E]"
          >
            -15s
          </button>
          <button
            type="button"
            onClick={() => onAdjust(15)}
            className="font-mono-num min-h-[44px] min-w-[44px] rounded-lg border border-[#22262E] bg-[#191C22] px-2 text-xs font-bold text-[#F4F5F7] active:bg-[#22262E]"
          >
            +15s
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="flex min-h-[44px] items-center gap-1 rounded-lg bg-[#CCFF00] px-3 text-xs font-bold uppercase tracking-wider text-[#0A0B0D]"
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span>{isDone ? "Done" : "Skip"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
