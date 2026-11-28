"use client";

import React, { useMemo, useState } from "react";
import { formatForecastTime } from "@/lib/aqi";
import type { CleanerWindow, HourlySlot } from "@/lib/types";

interface ForecastChartProps {
  hourly: HourlySlot[];
  cleanerWindows?: CleanerWindow[];
}

type MetricKey = "pm25" | "aqi" | "pm10";

function getBarColor(pm25: number | null, aqi: number | null): string {
  const val = aqi ?? (pm25 !== null ? pm25 * 2 : 0);
  if (val <= 50) return "#059669"; // Good - Emerald
  if (val <= 100) return "#d97706"; // Moderate - Amber
  if (val <= 150) return "#ea580c"; // USG - Orange
  if (val <= 200) return "#dc2626"; // Unhealthy - Red
  if (val <= 300) return "#7e22ce"; // Very Unhealthy - Purple
  return "#881337"; // Hazardous - Maroon
}

export function ForecastChart({ hourly, cleanerWindows = [] }: ForecastChartProps) {
  const [metric, setMetric] = useState<MetricKey>("pm25");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const cleanerHours = useMemo(() => {
    const hours = new Set<string>();
    for (const w of cleanerWindows) {
      hours.add(w.start_time.slice(11, 13));
    }
    return hours;
  }, [cleanerWindows]);

  const { maxVal, unit, label } = useMemo(() => {
    const values = hourly.map((slot) => {
      const v = metric === "pm25" ? slot.pm25 : metric === "aqi" ? slot.aqi : slot.pm10;
      return v ?? 0;
    });
    const peak = Math.max(...values, 50);
    const niceMax = Math.ceil(peak / 50) * 50;
    return {
      maxVal: niceMax,
      unit: metric === "aqi" ? "US AQI" : "µg/m³",
      label: metric === "pm25" ? "PM2.5" : metric === "aqi" ? "US AQI" : "PM10",
    };
  }, [hourly, metric]);

  if (!hourly || hourly.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
        No 24-hour forecast data available for this snapshot.
      </div>
    );
  }

  const width = 760;
  const height = 240;
  const padLeft = 44;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const barGap = 4;
  const barW = Math.max(8, (plotW - barGap * (hourly.length - 1)) / hourly.length);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
    val: Math.round(maxVal * frac),
    y: padTop + plotH * (1 - frac),
  }));

  const activeSlot = hoveredIdx !== null ? hourly[hoveredIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Chart metric selector"
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
        >
          {(
            [
              { key: "pm25", text: "PM2.5 (µg/m³)" },
              { key: "aqi", text: "US AQI" },
              { key: "pm10", text: "PM10 (µg/m³)" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setMetric(tab.key)}
              aria-pressed={metric === tab.key}
              className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition-colors ${
                metric === tab.key
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.text}
            </button>
          ))}
        </div>

        <div className="min-h-[24px] text-xs font-medium text-slate-700" aria-live="polite">
          {activeSlot ? (
            <span className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono">
              <strong className="text-slate-900">{formatForecastTime(activeSlot.time)}</strong>
              <span>PM2.5: {activeSlot.pm25 ?? "—"} µg/m³</span>
              <span>·</span>
              <span>AQI: {activeSlot.aqi ?? "—"}</span>
              <span>·</span>
              <span>PM10: {activeSlot.pm10 ?? "—"}</span>
            </span>
          ) : (
            <span className="text-slate-500">
              Hover or tap any hour bar to inspect {label} ({unit})
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-gradient-to-b from-slate-50/70 to-white p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`24-hour ${label} forecast bar chart`}
          className="h-60 w-full min-w-[540px] select-none"
        >
          {/* Horizontal grid lines & Y-axis labels */}
          {yTicks.map((tick) => (
            <g key={tick.val}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={tick.y}
                y2={tick.y}
                stroke="#e2e8f0"
                strokeDasharray={tick.val === 0 ? undefined : "3 3"}
              />
              <text
                x={padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px] font-mono"
              >
                {tick.val}
              </text>
            </g>
          ))}

          {/* Bars */}
          {hourly.map((slot, idx) => {
            const rawVal =
              metric === "pm25" ? slot.pm25 : metric === "aqi" ? slot.aqi : slot.pm10;
            const numVal = rawVal ?? 0;
            const barH = Math.max(4, (numVal / maxVal) * plotH);
            const x = padLeft + idx * (barW + barGap);
            const y = padTop + plotH - barH;
            const hourStr = slot.time.slice(11, 13);
            const isCleaner = cleanerHours.has(hourStr);
            const isHovered = hoveredIdx === idx;
            const fill = getBarColor(slot.pm25, slot.aqi);

            return (
              <g
                key={slot.time}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(idx)}
                className="cursor-pointer"
              >
                {isCleaner && (
                  <rect
                    x={x - 2}
                    y={padTop}
                    width={barW + 4}
                    height={plotH}
                    rx={4}
                    fill="#ccfbf1"
                    opacity={0.55}
                  />
                )}
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={4}
                  fill={fill}
                  opacity={isHovered ? 1 : 0.86}
                  stroke={isHovered ? "#0f172a" : "none"}
                  strokeWidth={isHovered ? 1.5 : 0}
                >
                  <title>{`${formatForecastTime(slot.time)} — PM2.5: ${slot.pm25 ?? "—"} µg/m³, AQI: ${slot.aqi ?? "—"}`}</title>
                </rect>

                {/* X-axis label every 3 hours */}
                {idx % 3 === 0 && (
                  <text
                    x={x + barW / 2}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-slate-600 text-[10px] font-mono"
                  >
                    {formatForecastTime(slot.time)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" /> Good (0–50)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" /> Moderate (51–100)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-orange-600" /> Sensitive (101–150)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-red-600" /> Unhealthy (151–200)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-purple-700" /> Very Unhealthy (201–300)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-rose-900" /> Hazardous (301+)
        </span>
        {cleanerWindows.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-teal-400 bg-teal-100" /> Lower
            relative window
          </span>
        )}
      </div>
    </div>
  );
}
