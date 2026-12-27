"use client";

import { useMemo, useState } from "react";
import { X, Disc } from "lucide-react";
import { calculateBarbellPlates } from "@/lib/fitness";
import { formatNumberClean, type WeightUnit } from "@/lib/units";

interface PlateCalculatorModalProps {
  open: boolean;
  onClose: () => void;
  initialTargetWeight: number;
  unit: WeightUnit;
  onApplyWeight?: (displayWeight: number) => void;
}

function getPlateStyle(weight: number, unit: WeightUnit) {
  if (unit === "kg") {
    if (weight >= 25) return { h: "h-28", w: "w-4", bg: "bg-[#FF3B30] text-white" };
    if (weight >= 20) return { h: "h-28", w: "w-3.5", bg: "bg-[#2E7DFF] text-white" };
    if (weight >= 15) return { h: "h-24", w: "w-3.5", bg: "bg-[#FFD60A] text-[#0A0B0D]" };
    if (weight >= 10) return { h: "h-20", w: "w-3", bg: "bg-[#32D74B] text-[#0A0B0D]" };
    if (weight >= 5) return { h: "h-16", w: "w-3", bg: "bg-[#F4F5F7] text-[#0A0B0D]" };
    if (weight >= 2.5) return { h: "h-12", w: "w-2.5", bg: "bg-[#8E95A2] text-[#0A0B0D]" };
    return { h: "h-10", w: "w-2", bg: "bg-[#5A6170] text-white" };
  }
  if (weight >= 45) return { h: "h-28", w: "w-4", bg: "bg-[#2E7DFF] text-white" };
  if (weight >= 35) return { h: "h-24", w: "w-3.5", bg: "bg-[#FFD60A] text-[#0A0B0D]" };
  if (weight >= 25) return { h: "h-20", w: "w-3.5", bg: "bg-[#32D74B] text-[#0A0B0D]" };
  if (weight >= 10) return { h: "h-16", w: "w-3", bg: "bg-[#F4F5F7] text-[#0A0B0D]" };
  if (weight >= 5) return { h: "h-12", w: "w-2.5", bg: "bg-[#8E95A2] text-[#0A0B0D]" };
  return { h: "h-10", w: "w-2", bg: "bg-[#5A6170] text-white" };
}

export function PlateCalculatorModal({
  open,
  onClose,
  initialTargetWeight,
  unit,
  onApplyWeight,
}: PlateCalculatorModalProps) {
  const defaultBar = unit === "kg" ? 20 : 45;
  const [targetInput, setTargetInput] = useState(
    initialTargetWeight > 0 ? String(initialTargetWeight) : unit === "kg" ? "80" : "185"
  );
  const [barInput, setBarInput] = useState(String(defaultBar));

  const targetVal = parseFloat(targetInput) || 0;
  const barVal = parseFloat(barInput) || 0;

  const result = useMemo(
    () => calculateBarbellPlates(targetVal, barVal, unit),
    [targetVal, barVal, unit]
  );

  if (!open) return null;

  const barPresets = unit === "kg" ? [20, 15, 10] : [45, 35, 25];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Barbell Plate Calculator"
    >
      <div className="w-full max-w-md rounded-t-2xl border border-[#22262E] bg-[#121418] p-4 shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#22262E] pb-3">
          <div className="flex items-center gap-2">
            <Disc className="h-5 w-5 text-[#CCFF00]" />
            <h2 className="font-display text-xl font-bold uppercase tracking-wide text-[#F4F5F7]">
              Plate Calculator
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plate calculator"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#22262E] bg-[#191C22] text-[#8E95A2] hover:text-[#F4F5F7]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#8E95A2]">
              Target ({unit})
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              className="font-mono-num min-h-[44px] w-full rounded-lg border border-[#22262E] bg-[#191C22] px-3 text-lg font-bold text-[#F4F5F7] focus:border-[#CCFF00] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#8E95A2]">
              Bar ({unit})
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={barInput}
              onChange={(e) => setBarInput(e.target.value)}
              className="font-mono-num min-h-[44px] w-full rounded-lg border border-[#22262E] bg-[#191C22] px-3 text-lg font-bold text-[#F4F5F7] focus:border-[#CCFF00] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6170]">
            Bar Presets:
          </span>
          {barPresets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setBarInput(String(preset))}
              className={`font-mono-num min-h-[34px] rounded border px-2.5 text-xs font-semibold transition-colors ${
                Number(barInput) === preset
                  ? "border-[#CCFF00] bg-[#CCFF00]/15 text-[#CCFF00]"
                  : "border-[#22262E] bg-[#191C22] text-[#8E95A2] hover:text-[#F4F5F7]"
              }`}
            >
              {preset} {unit}
            </button>
          ))}
        </div>

        {/* Visual Barbell Sleeve (One Side + Center Collar) */}
        <div className="mt-4 rounded-xl border border-[#22262E] bg-[#0A0B0D] p-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="uppercase tracking-wider text-[#8E95A2]">
              Per Side Load
            </span>
            <span className="font-mono-num font-bold text-[#CCFF00]">
              {formatNumberClean(result.totalPlateWeightPerSide)} {unit} / side
            </span>
          </div>

          <div className="flex min-h-[128px] items-center justify-center overflow-x-auto py-2">
            {/* Bar shaft */}
            <div className="h-3 w-12 shrink-0 rounded-l bg-[#5A6170]" />
            {/* Collar */}
            <div className="h-8 w-2.5 shrink-0 rounded-sm bg-[#8E95A2]" />
            {/* Plates */}
            {result.orderedPlatesPerSide.length === 0 ? (
              <div className="flex h-3 w-28 items-center justify-center rounded-r bg-[#3A404B] px-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8E95A2]">
                  Empty Bar
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-0.5">
                {result.orderedPlatesPerSide.map((plate, idx) => {
                  const st = getPlateStyle(plate, unit);
                  return (
                    <div
                      key={`${plate}-${idx}`}
                      title={`${plate} ${unit}`}
                      className={`${st.h} ${st.w} flex shrink-0 items-center justify-center rounded-sm border border-black/40 ${st.bg}`}
                    >
                      <span className="font-mono-num -rotate-90 text-[9px] font-bold leading-none tracking-tighter">
                        {plate}
                      </span>
                    </div>
                  );
                })}
                {/* Sleeve tip */}
                <div className="h-3 w-8 shrink-0 rounded-r bg-[#5A6170]" />
              </div>
            )}
          </div>

          {/* Plate count chips */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {result.platesPerSide.length > 0 ? (
              result.platesPerSide.map((item) => (
                <span
                  key={item.weight}
                  className="font-mono-num inline-flex items-center gap-1 rounded border border-[#22262E] bg-[#191C22] px-2.5 py-1 text-xs font-semibold text-[#F4F5F7]"
                >
                  <span className="text-[#CCFF00]">{item.count}×</span>
                  <span>
                    {item.weight} {unit}
                  </span>
                </span>
              ))
            ) : (
              <span className="text-xs text-[#8E95A2]">
                {result.isUnderBarWeight
                  ? `Target is below bar weight (${result.barWeight} ${unit}).`
                  : "Bar only — no plates needed."}
              </span>
            )}
          </div>

          {result.remainder > 0 && (
            <p className="font-mono-num mt-2 text-xs text-[#FF9F0A]">
              Closest achievable: {formatNumberClean(result.achievableWeight)} {unit} (
              {formatNumberClean(result.remainder)} {unit} short)
            </p>
          )}
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-lg border border-[#22262E] bg-[#191C22] text-sm font-semibold text-[#F4F5F7]"
          >
            Close
          </button>
          {onApplyWeight && (
            <button
              type="button"
              onClick={() => {
                onApplyWeight(result.achievableWeight);
                onClose();
              }}
              className="font-mono-num min-h-[44px] flex-1 rounded-lg bg-[#CCFF00] px-4 text-sm font-bold text-[#0A0B0D]"
            >
              Use {formatNumberClean(result.achievableWeight)} {unit}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
