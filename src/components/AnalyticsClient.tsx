"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Trophy } from "lucide-react";
import { useUnit } from "./UnitProvider";
import { useSync } from "./SyncProvider";
import { getAnalyticsData } from "@/lib/local-repo";
import { formatWeight, kgToDisplay } from "@/lib/units";

type MetricKey = "best1RM" | "maxWeightKg" | "volumeKg";

export function AnalyticsClient() {
  const { unit } = useUnit();
  const { dbReady } = useSync();
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>("");
  const [metric, setMetric] = useState<MetricKey>("best1RM");

  const data = useLiveQuery(
    () =>
      dbReady
        ? getAnalyticsData(selectedExerciseId || undefined)
        : Promise.resolve(undefined),
    [dbReady, selectedExerciseId],
    undefined
  );

  const chartSeries = useMemo(() => {
    if (!data) return [];
    return data.progression.map((pt) => ({
      label: pt.label,
      value:
        metric === "best1RM"
          ? kgToDisplay(pt.best1RM, unit)
          : metric === "maxWeightKg"
            ? kgToDisplay(pt.maxWeightKg, unit)
            : Math.round(kgToDisplay(pt.volumeKg, unit)),
    }));
  }, [data, metric, unit]);

  if (!dbReady || data === undefined) {
    return (
      <div className="space-y-4">
        <div className="h-64 animate-pulse rounded-xl border border-[#22262E] bg-[#121418]" />
        <div className="h-64 animate-pulse rounded-xl border border-[#22262E] bg-[#121418]" />
      </div>
    );
  }

  const effectiveExerciseId =
    selectedExerciseId || data.activeExerciseId || "";

  return (
    <div className="space-y-5">
      {/* Exercise Strength Progression */}
      <section className="rounded-xl border border-[#22262E] bg-[#121418] p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#CCFF00]">
              Strength Curve
            </p>
            <h2 className="font-display text-xl font-bold uppercase text-[#F4F5F7]">
              Exercise Progression
            </h2>
          </div>
          <span className="font-mono-num text-xs text-[#8E95A2]">
            {data.totalCompletedSessions} sessions
          </span>
        </div>

        <div className="mt-3">
          <label htmlFor="analytics-exercise" className="sr-only">
            Select Exercise
          </label>
          <select
            id="analytics-exercise"
            value={effectiveExerciseId}
            disabled={data.exercisesWithData.length === 0}
            onChange={(e) => setSelectedExerciseId(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-[#22262E] bg-[#191C22] px-3 text-sm font-semibold text-[#F4F5F7] focus:border-[#CCFF00] focus:outline-none disabled:opacity-60"
          >
            {data.exercisesWithData.length === 0 ? (
              <option value="">No exercises logged yet</option>
            ) : (
              data.exercisesWithData.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.muscleGroup})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          {(
            [
              { key: "best1RM", label: "Est. 1RM" },
              { key: "maxWeightKg", label: "Max Load" },
              { key: "volumeKg", label: "Volume" },
            ] as const
          ).map((tab) => {
            const active = metric === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setMetric(tab.key)}
                className={`min-h-[36px] rounded-md border text-xs font-bold uppercase tracking-wider transition-colors ${
                  active
                    ? "border-[#CCFF00] bg-[#CCFF00] text-[#0A0B0D]"
                    : "border-[#22262E] bg-[#191C22] text-[#8E95A2]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 h-[220px] w-full">
          {chartSeries.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-[#8E95A2]">
              No logged working sets for this exercise yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartSeries}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid stroke="#22262E" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#8E95A2"
                  tick={{ fill: "#8E95A2", fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: "#22262E" }}
                />
                <YAxis
                  stroke="#8E95A2"
                  tick={{ fill: "#8E95A2", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  domain={["auto", "auto"]}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0A0B0D",
                    border: "1px solid #22262E",
                    borderRadius: "8px",
                    color: "#F4F5F7",
                    fontSize: "12px",
                  }}
                  formatter={(value: number | string) => [`${value} ${unit}`, "Value"]}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="#CCFF00"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#CCFF00", stroke: "#0A0B0D", strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: "#CCFF00" }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Weekly Effective Sets per Muscle Group */}
      <section className="rounded-xl border border-[#22262E] bg-[#121418] p-4">
        <div className="mb-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-[#CCFF00]">
            Last 7 Days
          </p>
          <h2 className="font-display text-xl font-bold uppercase text-[#F4F5F7]">
            Weekly Effective Sets
          </h2>
        </div>

        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.weeklyMuscleSets}
              margin={{ top: 8, right: 8, left: -18, bottom: 16 }}
            >
              <CartesianGrid stroke="#22262E" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="muscleGroup"
                stroke="#8E95A2"
                tick={{ fill: "#8E95A2", fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: "#22262E" }}
                interval={0}
                angle={-20}
                textAnchor="end"
              />
              <YAxis
                stroke="#8E95A2"
                tick={{ fill: "#8E95A2", fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0A0B0D",
                  border: "1px solid #22262E",
                  borderRadius: "8px",
                  color: "#F4F5F7",
                  fontSize: "12px",
                }}
                formatter={(value: number | string) => [`${value} sets`, "Effective"]}
              />
              <Bar dataKey="sets" fill="#CCFF00" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Recent PRs */}
      <section className="rounded-xl border border-[#22262E] bg-[#121418] p-4">
        <div className="mb-3 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#CCFF00]" />
          <h2 className="font-display text-xl font-bold uppercase text-[#F4F5F7]">
            Recent Personal Records
          </h2>
        </div>

        {data.recentPRs.length === 0 ? (
          <p className="text-xs text-[#8E95A2]">
            Complete workouts to unlock personal records.
          </p>
        ) : (
          <div className="space-y-2">
            {data.recentPRs.map((pr) => (
              <div
                key={pr.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#22262E] bg-[#0A0B0D] px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[#F4F5F7]">
                    {pr.exerciseName}
                  </div>
                  <div className="font-mono-num text-xs text-[#8E95A2]">
                    {formatWeight(pr.weightKg, unit)} {unit} × {pr.reps}
                    {pr.estimated1RM
                      ? ` · 1RM ${formatWeight(pr.estimated1RM, unit)} ${unit}`
                      : ""}
                  </div>
                </div>
                <span className="shrink-0 rounded bg-[#CCFF00] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#0A0B0D]">
                  {pr.reasons.join(" · ")}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
