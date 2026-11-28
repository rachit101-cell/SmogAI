"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/lib/context/AppContext";
import type { ActivityInput, ComparisonMetric, ImpactOverride, ModeType } from "@/lib/types";

export default function ImpactPage() {
  const { plan, acceptedActionIds, handleApiError, t } = useApp();

  const [metrics, setMetrics] = useState<ComparisonMetric[]>(plan?.metrics ?? []);
  const [baseline, setBaseline] = useState<ActivityInput[]>(plan?.baseline ?? []);
  const [alternative, setAlternative] = useState<ActivityInput[]>(plan?.proposed ?? []);
  const [overrides, setOverrides] = useState<Record<string, ImpactOverride>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (plan) {
      setMetrics(plan.metrics);
      setBaseline(plan.baseline);
      setAlternative(plan.proposed);
    }
  }, [plan]);

  if (!plan) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">{t.nav.impact}</h1>
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <p className="text-base text-slate-700">
            Generate a routine plan first to compare baseline vs. proposed exposure proxy and
            transport emissions.
          </p>
          <Link
            href="/routine"
            className="mt-4 inline-flex min-h-[44px] items-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Go to {t.nav.routine}
          </Link>
        </div>
      </div>
    );
  }

  const updateOverride = (activityId: string, patch: Partial<ImpactOverride>) => {
    setOverrides((prev) => ({
      ...prev,
      [activityId]: { ...prev[activityId], activity_id: activityId, ...patch },
    }));
  };

  const recompute = async (nextOverrides: Record<string, ImpactOverride> = overrides) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.computeImpact({
        plan_id: plan.plan_id,
        accepted_action_ids: acceptedActionIds,
        overrides: Object.values(nextOverrides),
      });
      setBaseline(res.baseline);
      setAlternative(res.alternative);
      setMetrics(res.metrics);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setOverrides({});
    void recompute({});
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t.nav.impact}</h1>
          <p className="text-sm text-slate-600">
            Deterministic server-side calculation without AI. Edit assumptions below to test
            scenarios.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
        >
          <RotateCcw aria-hidden="true" className="h-4 w-4" />
          <span>Reset Assumptions</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      <section aria-label="Impact comparison metrics" className="grid gap-4 md:grid-cols-2">
        {metrics.map((m) => (
          <article key={m.metric_id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">{m.label}</h2>
              <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {m.factor_version}
              </span>
            </div>

            {m.status === "unavailable" ? (
              <p className="mt-3 text-sm font-semibold text-amber-900">
                {t.common.unavailable} — Missing required forecast or factor inputs.
              </p>
            ) : (
              <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                <div className="rounded-lg bg-slate-50 p-3">
                  <dt className="text-xs text-slate-600">Baseline</dt>
                  <dd className="mt-1 text-lg font-bold text-slate-900">
                    {m.baseline ?? "—"} <span className="text-xs font-normal">{m.unit}</span>
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <dt className="text-xs text-slate-600">Proposed</dt>
                  <dd className="mt-1 text-lg font-bold text-slate-900">
                    {m.alternative ?? "—"} <span className="text-xs font-normal">{m.unit}</span>
                  </dd>
                </div>
                <div className="rounded-lg bg-teal-50 p-3">
                  <dt className="text-xs text-teal-900">Savings / Change</dt>
                  <dd className="mt-1 text-lg font-bold text-teal-950">
                    {m.difference !== null ? m.difference : "—"}{" "}
                    <span className="text-xs font-normal">{m.unit}</span>
                    {m.percent_change !== null && (
                      <span className="block text-xs font-semibold">({m.percent_change}%)</span>
                    )}
                  </dd>
                </div>
              </dl>
            )}

            <div className="mt-4 space-y-1 border-t border-slate-200 pt-3 text-xs text-slate-600">
              <p>
                <strong>Method:</strong> {m.method}
              </p>
              <p>
                <strong>Assumptions:</strong> {m.assumptions.join("; ")}
              </p>
              <p>
                <strong>Limitations:</strong> {m.limitations.join("; ")}
              </p>
            </div>
          </article>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">Editable Scenario Assumptions</h2>
          <button
            type="button"
            disabled={loading}
            onClick={() => void recompute()}
            className="min-h-[40px] rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? t.common.loading : "Recalculate"}
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th scope="col" className="px-3 py-2 font-semibold">
                  Activity
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Baseline Setting / Mode
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Proposed Mode
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Distance (km)
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Occupancy
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {alternative.map((alt, idx) => {
                const base = baseline[idx];
                const ov = overrides[alt.id];
                const currentMode = ov?.mode ?? alt.mode;
                const currentDist = ov?.distance_km ?? alt.distance_km;
                const currentOcc = ov?.occupancy ?? alt.occupancy;
                return (
                  <tr key={alt.id}>
                    <td className="px-3 py-2 font-medium text-slate-900">{alt.label}</td>
                    <td className="px-3 py-2 text-slate-700">
                      {base ? `${base.setting} / ${base.mode} (${base.distance_km} km)` : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        aria-label={`Mode for ${alt.label}`}
                        value={currentMode}
                        onChange={(e) =>
                          updateOverride(alt.id, { mode: e.target.value as ModeType })
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                      >
                        <option value="none">None</option>
                        <option value="car">Car</option>
                        <option value="two_wheeler">Two-Wheeler</option>
                        <option value="bus">Bus</option>
                        <option value="metro">Metro</option>
                        <option value="ev_car">EV Car</option>
                        <option value="walk">Walk</option>
                        <option value="cycle">Cycle</option>
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        aria-label={`Distance km for ${alt.label}`}
                        type="number"
                        min={0}
                        max={200}
                        step="0.5"
                        value={currentDist}
                        onChange={(e) =>
                          updateOverride(alt.id, { distance_km: Number(e.target.value) || 0 })
                        }
                        className="w-24 rounded border border-slate-300 px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        aria-label={`Occupancy for ${alt.label}`}
                        type="number"
                        min={1}
                        max={8}
                        value={currentOcc}
                        onChange={(e) =>
                          updateOverride(alt.id, { occupancy: Number(e.target.value) || 1 })
                        }
                        className="w-20 rounded border border-slate-300 px-2 py-1 text-sm"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
