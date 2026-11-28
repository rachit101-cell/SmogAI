"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  MessageSquare,
  ShieldCheck,
  Users,
  Wind,
} from "lucide-react";
import { CitySelector } from "@/components/CitySelector";
import { useApp } from "@/lib/context/AppContext";

export default function HomePage() {
  const router = useRouter();
  const { t, city, snapshot, appMode } = useApp();

  const aqiValue = snapshot?.aqi.value ?? "—";
  const pm25Value = snapshot?.pollutants.pm25 ?? "—";
  const pm10Value = snapshot?.pollutants.pm10 ?? "—";
  const categoryBadge = snapshot?.aqi.category
    ? snapshot.aqi.category.replaceAll("_", " ").toUpperCase()
    : t.common.unavailable.toUpperCase();

  return (
    <div className="space-y-8">
      {/* Hero Banner with Live Delhi Telemetry Preview */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="h-1.5 w-full bg-gradient-to-r from-teal-600 via-amber-500 to-rose-600" />
        <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-300 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900">
              <Wind aria-hidden="true" className="h-3.5 w-3.5" />
              {appMode === "demo" ? t.demoModeBadge : t.liveModeBadge}
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {t.appName}
            </h1>
            <p className="text-base leading-relaxed text-slate-700">{t.tagline}</p>
            <p className="text-sm text-slate-600">
              {appMode === "demo" ? t.common.offlineDemoNote : t.common.liveModeNote}
            </p>

            <div className="pt-2">
              <CitySelector
                onSelected={() => {
                  router.push("/dashboard");
                }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/dashboard"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800"
              >
                <span>{t.common.startJourney}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
              <Link
                href="/routine"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
              >
                <span>{t.nav.routine}</span>
              </Link>
              {city && (
                <span className="text-sm text-slate-600">
                  Active: <strong className="text-slate-900">{city.name}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Atmospheric Telemetry Card */}
          <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5 text-white shadow-md lg:col-span-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-300">
                Delhi Air Snapshot
              </span>
              <span className="rounded-full bg-rose-600/20 px-2.5 py-0.5 text-xs font-semibold text-rose-300 ring-1 ring-rose-500/40">
                {categoryBadge}
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-3">
              <span className="font-mono text-5xl font-bold tracking-tight tabular-nums text-white">
                {aqiValue}
              </span>
              <span className="text-sm text-slate-400">US AQI</span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-800 pt-4">
              <div className="rounded-xl bg-slate-900/90 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  PM2.5
                </p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-300">
                  {pm25Value} <span className="text-xs font-normal text-slate-400">µg/m³</span>
                </p>
              </div>
              <div className="rounded-xl bg-slate-900/90 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  PM10
                </p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-200">
                  {pm10Value} <span className="text-xs font-normal text-slate-400">µg/m³</span>
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-slate-400">
              {t.aqi.modelledDisclaimer}
            </p>
          </div>
        </div>
      </section>

      {/* Core Workflows Grid */}
      <section aria-labelledby="features-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="features-heading" className="text-xl font-bold text-slate-900">
            Delhi Clean-Air Workflows
          </h2>
          <span className="text-xs font-medium text-slate-600">
            Deterministic math · Zero PII required
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Link
            href="/routine"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 group-hover:bg-teal-700 group-hover:text-white transition-colors">
              <CalendarClock aria-hidden="true" className="h-5 w-5" />
            </span>
            <h3 className="mt-3 text-base font-semibold text-slate-900">{t.nav.routine}</h3>
            <p className="mt-1 text-sm text-slate-600">
              Keep fixed commitments like school drop-off intact while shifting flexible outdoor
              activities and solo car trips safely.
            </p>
          </Link>

          <Link
            href="/home"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 group-hover:bg-teal-700 group-hover:text-white transition-colors">
              <ShieldCheck aria-hidden="true" className="h-5 w-5" />
            </span>
            <h3 className="mt-3 text-base font-semibold text-slate-900">{t.nav.healthyHome}</h3>
            <p className="mt-1 text-sm text-slate-600">
              Practical, low-cost indoor air actions tailored to your cooking fuel, exhaust, and
              filtration setup—without unsafe sealing advice.
            </p>
          </Link>

          <Link
            href="/impact"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 group-hover:bg-teal-700 group-hover:text-white transition-colors">
              <BarChart3 aria-hidden="true" className="h-5 w-5" />
            </span>
            <h3 className="mt-3 text-base font-semibold text-slate-900">{t.nav.impact}</h3>
            <p className="mt-1 text-sm text-slate-600">
              Transparent, formula-backed outdoor PM2.5 exposure proxy and transport CO₂ savings
              with adjustable commute assumptions.
            </p>
          </Link>

          <Link
            href="/community"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 group-hover:bg-teal-700 group-hover:text-white transition-colors">
              <Users aria-hidden="true" className="h-5 w-5" />
            </span>
            <h3 className="mt-3 text-base font-semibold text-slate-900">{t.nav.community}</h3>
            <p className="mt-1 text-sm text-slate-600">
              Join neighborhood challenges via expiring invite codes with duplicate-safe logging and
              k≥5 privacy-filtered collective totals.
            </p>
          </Link>

          <Link
            href="/assistant"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md sm:col-span-2 lg:col-span-2"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 group-hover:bg-teal-700 group-hover:text-white transition-colors">
              <MessageSquare aria-hidden="true" className="h-5 w-5" />
            </span>
            <h3 className="mt-3 text-base font-semibold text-slate-900">{t.nav.assistant}</h3>
            <p className="mt-1 text-sm text-slate-600">
              Bilingual (English &amp; हिन्दी) guidance grounded in your Delhi snapshot and household
              routine, with strict medical-diagnosis boundaries.
            </p>
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700 shadow-xs">
        <strong className="text-slate-900">Privacy &amp; Safety:</strong> {t.common.privacyNote}{" "}
        {t.safety.noDiagnosis}
      </section>
    </div>
  );
}
