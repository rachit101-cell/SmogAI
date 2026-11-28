"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertTriangle, BarChart2, Clock, RefreshCw, ShieldAlert, Table } from "lucide-react";
import { CitySelector } from "@/components/CitySelector";
import { ForecastChart } from "@/components/ForecastChart";
import { useApp } from "@/lib/context/AppContext";

function categoryLabel(cat: string | null, t: ReturnType<typeof useApp>["t"]): string {
  switch (cat) {
    case "good":
      return t.aqi.good;
    case "moderate":
      return t.aqi.moderate;
    case "unhealthy_for_sensitive_groups":
      return t.aqi.usg;
    case "unhealthy":
      return t.aqi.unhealthy;
    case "very_unhealthy":
      return t.aqi.veryUnhealthy;
    case "hazardous":
      return t.aqi.hazardous;
    default:
      return t.common.unavailable;
  }
}

function categoryBadgeStyle(cat: string | null): string {
  switch (cat) {
    case "good":
      return "border-emerald-300 bg-emerald-50 text-emerald-900";
    case "moderate":
      return "border-amber-300 bg-amber-50 text-amber-900";
    case "unhealthy_for_sensitive_groups":
      return "border-orange-300 bg-orange-50 text-orange-900";
    case "unhealthy":
      return "border-red-300 bg-red-50 text-red-900";
    case "very_unhealthy":
      return "border-purple-300 bg-purple-50 text-purple-900";
    case "hazardous":
      return "border-rose-400 bg-rose-100 text-rose-950";
    default:
      return "border-slate-300 bg-slate-100 text-slate-800";
  }
}

export default function DashboardPage() {
  const { city, snapshot, envLoading, envError, refreshEnvironment, t } = useApp();
  const [viewMode, setViewMode] = useState<"table" | "chart">("chart");

  const isSevere =
    snapshot?.aqi.category === "unhealthy" ||
    snapshot?.aqi.category === "very_unhealthy" ||
    snapshot?.aqi.category === "hazardous";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.nav.dashboard}</h1>
          <p className="text-sm text-slate-600">{t.aqi.standardLabel}</p>
        </div>
        {city && (
          <button
            type="button"
            disabled={envLoading}
            onClick={() => void refreshEnvironment()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${envLoading ? "animate-spin" : ""}`} />
            <span>{envLoading ? t.common.loading : "Refresh"}</span>
          </button>
        )}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <CitySelector compact />
      </section>

      {!city && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <p className="text-base text-slate-700">{t.common.noCitySelected}</p>
        </section>
      )}

      {envLoading && !snapshot && (
        <section aria-busy="true" className="rounded-2xl border border-slate-200 bg-white p-6">
          <p role="status" className="text-sm font-medium text-slate-700">
            {t.common.loading}
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="h-28 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-28 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-28 animate-pulse rounded-xl bg-slate-200" />
          </div>
        </section>
      )}

      {envError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"
        >
          <span>{envError}</span>
          <button
            type="button"
            onClick={() => void refreshEnvironment()}
            className="min-h-[36px] rounded-lg bg-red-800 px-3 py-1.5 text-xs font-semibold text-white"
          >
            {t.common.retry}
          </button>
        </div>
      )}

      {snapshot && (
        <>
          {snapshot.status === "stale" && (
            <div
              role="status"
              className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
            >
              <strong>{t.staleDataBadge}:</strong> Cached snapshot is {snapshot.age_seconds}s old.
              Time-specific cleaner windows are suppressed until fresh data loads.
            </div>
          )}

          {isSevere && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-rose-950 shadow-xs"
            >
              <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
              <div>
                <p className="font-semibold">Severe Pollution Advisory</p>
                <p className="text-sm">{t.aqi.severeAdvisory}</p>
              </div>
            </div>
          )}

          {/* Metric Cards */}
          <section aria-label="Current air quality metrics" className="grid gap-4 sm:grid-cols-3">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  {snapshot.standard}
                </p>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${categoryBadgeStyle(
                    snapshot.aqi.category
                  )}`}
                >
                  {categoryLabel(snapshot.aqi.category, t)}
                </span>
              </div>
              <p className="mt-3 font-mono text-4xl font-bold tabular-nums text-slate-900">
                {snapshot.aqi.value !== null ? snapshot.aqi.value : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-600">Delhi Hyperlocal Index</p>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {t.aqi.pm25}
              </p>
              <p className="mt-3 font-mono text-4xl font-bold tabular-nums text-slate-900">
                {snapshot.pollutants.pm25 !== null ? snapshot.pollutants.pm25 : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {snapshot.pollutants.pm25 === null
                  ? t.common.unavailable
                  : `${snapshot.pollutants.unit} · Fine particulate`}
              </p>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {t.aqi.pm10}
              </p>
              <p className="mt-3 font-mono text-4xl font-bold tabular-nums text-slate-900">
                {snapshot.pollutants.pm10 !== null ? snapshot.pollutants.pm10 : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {snapshot.pollutants.pm10 === null
                  ? t.common.unavailable
                  : `${snapshot.pollutants.unit} · Coarse dust & smoke`}
              </p>
            </article>
          </section>

          {/* 24-Hour Forecast (Chart + Table Toggle) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">24-Hour Forecast</h2>
                <p className="text-xs text-slate-600">
                  Hourly modelled PM2.5, PM10, and US AQI progression for New Delhi
                </p>
              </div>
              <div role="group" aria-label="Forecast view toggle" className="inline-flex gap-1">
                <button
                  type="button"
                  onClick={() => setViewMode("chart")}
                  aria-pressed={viewMode === "chart"}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === "chart"
                      ? "border-teal-700 bg-teal-700 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <BarChart2 aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{t.aqi.chartView}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  aria-pressed={viewMode === "table"}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === "table"
                      ? "border-teal-700 bg-teal-700 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Table aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{t.aqi.tableView}</span>
                </button>
              </div>
            </div>

            {viewMode === "chart" && (
              <ForecastChart hourly={snapshot.hourly} cleanerWindows={snapshot.cleaner_windows} />
            )}

            <div
              className={viewMode === "table" ? "mt-2 overflow-x-auto" : "sr-only"}
              tabIndex={viewMode === "table" ? 0 : -1}
              aria-label="Hourly air quality forecast table"
            >
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th scope="col" className="px-3 py-2 font-semibold text-slate-800">
                      Local Time
                    </th>
                    <th scope="col" className="px-3 py-2 font-semibold text-slate-800">
                      {t.aqi.pm25}
                    </th>
                    <th scope="col" className="px-3 py-2 font-semibold text-slate-800">
                      {t.aqi.pm10}
                    </th>
                    <th scope="col" className="px-3 py-2 font-semibold text-slate-800">
                      US AQI
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {snapshot.hourly.map((slot) => (
                    <tr key={slot.time} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-mono font-medium text-slate-900">
                        {slot.time.slice(11, 16)}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-700">
                        {slot.pm25 !== null ? slot.pm25 : "—"}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-700">
                        {slot.pm10 !== null ? slot.pm10 : "—"}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-700">
                        {slot.aqi !== null ? slot.aqi : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {snapshot.cleaner_windows.length > 0 && (
            <section className="rounded-2xl border border-teal-200 bg-teal-50/80 p-5">
              <div className="flex items-center gap-2">
                <Clock aria-hidden="true" className="h-4 w-4 text-teal-800" />
                <h2 className="text-base font-bold text-teal-950">
                  Lower Relative Pollution Windows (Not Guaranteed Safe)
                </h2>
              </div>
              <ul className="mt-2 space-y-1.5 text-sm text-teal-900">
                {snapshot.cleaner_windows.map((w) => (
                  <li key={w.start_time}>
                    <strong className="font-mono">
                      {w.start_time.slice(11, 16)}–{w.end_time.slice(11, 16)}
                    </strong>{" "}
                    (avg PM2.5: {w.avg_pm25} µg/m³) — {w.note}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Priority Actions */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <ShieldAlert aria-hidden="true" className="h-5 w-5 text-teal-700" />
              <h2 className="text-lg font-bold text-slate-900">Priority Actions</h2>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {snapshot.priority_actions.map((act) => (
                <article
                  key={act.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/80 p-4"
                >
                  <h3 className="text-sm font-semibold text-slate-900">{act.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">{act.reason}</p>
                </article>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/routine"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                Optimize My Routine
              </Link>
              <Link
                href="/home"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Healthy Home Advice
              </Link>
            </div>
          </section>

          {/* Provenance Metadata */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700 shadow-xs">
            <div className="grid gap-2 sm:grid-cols-2">
              <p>
                <strong>Source:</strong> {snapshot.source}
              </p>
              <p>
                <strong>Type:</strong> {snapshot.model_vs_measurement}
              </p>
              <p>
                <strong>Valid at:</strong> <span className="font-mono">{snapshot.valid_at}</span> (
                {snapshot.timezone})
              </p>
              <p>
                <strong>Status:</strong> {snapshot.status.toUpperCase()}
              </p>
            </div>
            <p className="mt-2 text-xs text-slate-600">{t.aqi.modelledDisclaimer}</p>
          </section>
        </>
      )}
    </div>
  );
}
