"use client";

import { useUnit } from "./UnitProvider";
import type { WeightUnit } from "@/lib/units";

export function UnitToggle() {
  const { unit, setUnit } = useUnit();

  const handleSelect = (next: WeightUnit) => {
    if (next !== unit) {
      void setUnit(next);
    }
  };

  return (
    <div
      role="group"
      aria-label="Weight unit toggle"
      className="inline-flex min-h-[44px] items-center rounded-md border border-[#22262E] bg-[#191C22] p-1"
    >
      {(["kg", "lbs"] as const).map((option) => {
        const active = unit === option;
        return (
          <button
            key={option}
            type="button"
            onClick={() => handleSelect(option)}
            aria-pressed={active}
            className={`min-h-[34px] min-w-[44px] rounded px-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
              active
                ? "bg-[#CCFF00] text-[#0A0B0D]"
                : "text-[#8E95A2] hover:text-[#F4F5F7]"
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
