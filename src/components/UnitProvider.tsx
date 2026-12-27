"use client";

import React, { createContext, useContext } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { getAppSettings, updateAppSettings } from "@/lib/local-repo";
import type { WeightUnit } from "@/lib/units";
import { useSync } from "./SyncProvider";

interface UnitContextValue {
  unit: WeightUnit;
  defaultRestSec: number;
  defaultBarWeightKg: number;
  setUnit: (unit: WeightUnit) => Promise<void>;
  loaded: boolean;
}

const UnitContext = createContext<UnitContextValue>({
  unit: "kg",
  defaultRestSec: 90,
  defaultBarWeightKg: 20,
  setUnit: async () => {},
  loaded: false,
});

export function UnitProvider({ children }: { children: React.ReactNode }) {
  const { dbReady } = useSync();
  const settings = useLiveQuery(
    () => (dbReady ? getAppSettings() : Promise.resolve(undefined)),
    [dbReady],
    undefined
  );

  const unit: WeightUnit = settings?.unit === "lbs" ? "lbs" : "kg";
  const defaultRestSec = settings?.defaultRestSec ?? 90;
  const defaultBarWeightKg = settings?.defaultBarWeightKg ?? 20;
  const loaded = dbReady && settings !== undefined;

  const setUnit = async (nextUnit: WeightUnit) => {
    await updateAppSettings({ unit: nextUnit });
  };

  return (
    <UnitContext.Provider
      value={{ unit, defaultRestSec, defaultBarWeightKg, setUnit, loaded }}
    >
      {children}
    </UnitContext.Provider>
  );
}

export function useUnit() {
  return useContext(UnitContext);
}
