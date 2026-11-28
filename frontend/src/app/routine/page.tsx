"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/lib/context/AppContext";
import type {
  ActivityInput,
  BudgetBand,
  CookingType,
  ModeType,
  ProfilePayload,
  SensitivityFlag,
  SettingType,
  TransportOption,
} from "@/lib/types";

const SAMPLE_DEMO_ACTIVITIES: ActivityInput[] = [
  {
    id: "school_trip",
    label: "School Drop-off",
    start_minute: 480,
    duration_min: 30,
    setting: "transit",
    flexible: false,
    mode: "car",
    distance_km: 12,
    occupancy: 1,
  },
  {
    id: "evening_run",
    label: "Evening Outdoor Exercise",
    start_minute: 1080,
    duration_min: 45,
    setting: "outdoor",
    flexible: true,
    earliest_minute: 960,
    latest_minute: 1200,
    mode: "walk",
    distance_km: 3,
    occupancy: 1,
  },
];

function formatMinute(mins: number): string {
  const h = Math.floor(mins / 60)
    .toString()
    .padStart(2, "0");
  const m = (mins % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}

export default function RoutinePage() {
  const {
    city,
    snapshot,
    appMode,
    language,
    profile,
    setProfileState,
    plan,
    setPlan,
    acceptedActionIds,
    setAcceptedActionIds,
    handleApiError,
    t,
  } = useApp();

  const [householdSize, setHouseholdSize] = useState(profile?.household_size ?? 3);
  const [sensitivityFlags, setSensitivityFlags] = useState<SensitivityFlag[]>(
    profile?.sensitivity_flags ?? ["child"]
  );
  const [budgetBand, setBudgetBand] = useState<BudgetBand>(profile?.budget_band ?? "no_cost");
  const [cookingType, setCookingType] = useState<CookingType>(profile?.cooking_type ?? "gas");
  const [exhaust, setExhaust] = useState<boolean>(profile?.exhaust ?? true);
  const [purifier, setPurifier] = useState<boolean>(profile?.purifier ?? false);
  const [transportOptions, setTransportOptions] = useState<TransportOption[]>(
    profile?.transport_options ?? ["carpool", "public_transit"]
  );

  const [activities, setActivities] = useState<ActivityInput[]>(SAMPLE_DEMO_ACTIVITIES);
  const [submitting, setSubmitting] = useState(false);
  const [savingImpact, setSavingImpact] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setHouseholdSize(profile.household_size);
      setSensitivityFlags(profile.sensitivity_flags);
      setBudgetBand(profile.budget_band);
      setCookingType(profile.cooking_type);
      setExhaust(profile.exhaust);
      setPurifier(profile.purifier);
      setTransportOptions(profile.transport_options);
    }
  }, [profile]);

  const toggleFlag = (flag: SensitivityFlag) => {
    setSensitivityFlags((prev) =>
      prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag]
    );
  };

  const toggleTransport = (opt: TransportOption) => {
    setTransportOptions((prev) =>
      prev.includes(opt) ? prev.filter((o) => o !== opt) : [...prev, opt]
    );
  };

  const addActivity = () => {
    if (activities.length >= 20) return;
    setActivities((prev) => [
      ...prev,
      {
        id: `act_${Date.now()}`,
        label: "Daily Errand",
        start_minute: 600,
        duration_min: 30,
        setting: "transit",
        flexible: true,
        earliest_minute: 540,
        latest_minute: 900,
        mode: "car",
        distance_km: 5,
        occupancy: 1,
      },
    ]);
  };

  const updateActivity = (idx: number, patch: Partial<ActivityInput>) => {
    setActivities((prev) => prev.map((a, i) => (i === idx ? { ...a, ...patch } : a)));
  };

  const removeActivity = (idx: number) => {
    setActivities((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!city || !snapshot) {
      setErrorMsg(t.common.noCitySelected);
      return;
    }
    if (activities.length === 0) {
      setErrorMsg("Add at least one activity to generate a routine plan.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const payload: ProfilePayload = {
        city_id: city.city_id,
        household_size: householdSize,
        sensitivity_flags: sensitivityFlags,
        budget_band: budgetBand,
        cooking_type: cookingType,
        exhaust,
        purifier,
        transport_options: transportOptions,
        language,
      };
      const saved = await api.saveProfile(payload);
      setProfileState(saved.profile, saved.revision);

      const generated = await api.createPlan({
        profile_revision: saved.revision,
        snapshot_id: snapshot.snapshot_id,
        city_id: city.city_id,
        activities,
      });
      setPlan(generated);
      setAcceptedActionIds(generated.recommendations.map((r) => r.action_id));
      setStatusMsg("Personalized safety-checked routine generated.");
    } catch (err) {
      setErrorMsg(handleApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAccept = (actionId: string) => {
    setAcceptedActionIds((prev) =>
      prev.includes(actionId) ? prev.filter((id) => id !== actionId) : [...prev, actionId]
    );
  };

  const handleSaveAccepted = async () => {
    if (!plan) return;
    setSavingImpact(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await api.computeImpact({
        plan_id: plan.plan_id,
        accepted_action_ids: acceptedActionIds,
        overrides: [],
      });
      setPlan({
        ...plan,
        proposed: updated.alternative,
        metrics: updated.metrics,
      });
      setStatusMsg("Accepted routine changes saved and impact recalculated.");
    } catch (err) {
      setErrorMsg(handleApiError(err));
    } finally {
      setSavingImpact(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t.nav.routine}</h1>
          <p className="text-sm text-slate-600">
            Configure household context and daily activities. Fixed commitments are always preserved.
          </p>
        </div>
        {appMode === "demo" && (
          <button
            type="button"
            onClick={() => setActivities(SAMPLE_DEMO_ACTIVITIES)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
          >
            Load Sample Demo Routine
          </button>
        )}
      </div>

      {!city && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          {t.common.noCitySelected}{" "}
          <Link href="/dashboard" className="font-semibold underline">
            {t.nav.dashboard}
          </Link>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {errorMsg}
        </div>
      )}

      {statusMsg && (
        <div role="status" className="rounded-xl border border-teal-300 bg-teal-50 p-4 text-sm text-teal-950">
          {statusMsg}
        </div>
      )}

      <form onSubmit={(e) => void handleGeneratePlan(e)} className="space-y-6">
        <fieldset className="rounded-xl border border-slate-200 bg-white p-5">
          <legend className="px-2 text-base font-bold text-slate-900">Household Profile</legend>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="hh-size" className="block text-sm font-medium text-slate-800">
                Household Size (1–20)
              </label>
              <input
                id="hh-size"
                type="number"
                min={1}
                max={20}
                value={householdSize}
                onChange={(e) => setHouseholdSize(Number(e.target.value) || 1)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
              />
            </div>

            <div>
              <label htmlFor="budget-band" className="block text-sm font-medium text-slate-800">
                Budget Preference
              </label>
              <select
                id="budget-band"
                value={budgetBand}
                onChange={(e) => setBudgetBand(e.target.value as BudgetBand)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
              >
                <option value="no_cost">No Cost Only</option>
                <option value="low_cost">Low Cost</option>
                <option value="moderate">Moderate</option>
              </select>
            </div>

            <div>
              <label htmlFor="cooking-type" className="block text-sm font-medium text-slate-800">
                Primary Cooking Fuel
              </label>
              <select
                id="cooking-type"
                value={cookingType}
                onChange={(e) => setCookingType(e.target.value as CookingType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
              >
                <option value="gas">Piped Gas</option>
                <option value="lpg">LPG Cylinder</option>
                <option value="induction_electric">Induction / Electric</option>
                <option value="biomass_solid">Solid / Biomass Fuel</option>
              </select>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className="text-sm font-medium text-slate-800">
                Broad Sensitivity Flags (Optional, Non-Medical)
              </legend>
              <div className="mt-2 flex flex-wrap gap-3">
                {(["child", "older_adult", "respiratory_sensitivity"] as SensitivityFlag[]).map(
                  (flag) => (
                    <label key={flag} className="inline-flex items-center gap-2 text-sm text-slate-800">
                      <input
                        type="checkbox"
                        checked={sensitivityFlags.includes(flag)}
                        onChange={() => toggleFlag(flag)}
                        className="h-4 w-4"
                      />
                      <span>{flag.replace(/_/g, " ")}</span>
                    </label>
                  )
                )}
              </div>
            </fieldset>

            <fieldset>
              <legend className="text-sm font-medium text-slate-800">
                Available Commute Alternatives
              </legend>
              <div className="mt-2 flex flex-wrap gap-3">
                {(
                  [
                    "carpool",
                    "public_transit",
                    "ev_cab",
                    "remote_work",
                    "walk_cycle",
                  ] as TransportOption[]
                ).map((opt) => (
                  <label key={opt} className="inline-flex items-center gap-2 text-sm text-slate-800">
                    <input
                      type="checkbox"
                      checked={transportOptions.includes(opt)}
                      onChange={() => toggleTransport(opt)}
                      className="h-4 w-4"
                    />
                    <span>{opt.replace(/_/g, " ")}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="mt-4 flex flex-wrap gap-6">
            <label className="inline-flex items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={exhaust}
                onChange={(e) => setExhaust(e.target.checked)}
                className="h-4 w-4"
              />
              <span>Vented kitchen exhaust available</span>
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={purifier}
                onChange={(e) => setPurifier(e.target.checked)}
                className="h-4 w-4"
              />
              <span>True HEPA air purifier available</span>
            </label>
          </div>
        </fieldset>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Daily Activities ({activities.length}/20)
            </h2>
            <button
              type="button"
              onClick={addActivity}
              disabled={activities.length >= 20}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>Add Activity</span>
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {activities.map((act, idx) => (
              <div
                key={act.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-4"
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label
                      htmlFor={`act-label-${act.id}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Activity Label
                    </label>
                    <input
                      id={`act-label-${act.id}`}
                      type="text"
                      required
                      maxLength={100}
                      value={act.label}
                      onChange={(e) => updateActivity(idx, { label: e.target.value })}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`act-start-${act.id}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Start Minute (0–1435, {formatMinute(act.start_minute)})
                    </label>
                    <input
                      id={`act-start-${act.id}`}
                      type="number"
                      min={0}
                      max={1435}
                      value={act.start_minute}
                      onChange={(e) =>
                        updateActivity(idx, { start_minute: Number(e.target.value) || 0 })
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`act-dur-${act.id}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Duration (5–720 min)
                    </label>
                    <input
                      id={`act-dur-${act.id}`}
                      type="number"
                      min={5}
                      max={720}
                      value={act.duration_min}
                      onChange={(e) =>
                        updateActivity(idx, { duration_min: Number(e.target.value) || 5 })
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`act-setting-${act.id}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Setting
                    </label>
                    <select
                      id={`act-setting-${act.id}`}
                      value={act.setting}
                      onChange={(e) =>
                        updateActivity(idx, { setting: e.target.value as SettingType })
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    >
                      <option value="indoor">Indoor</option>
                      <option value="outdoor">Outdoor</option>
                      <option value="transit">Transit</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor={`act-mode-${act.id}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Travel Mode
                    </label>
                    <select
                      id={`act-mode-${act.id}`}
                      value={act.mode}
                      onChange={(e) =>
                        updateActivity(idx, { mode: e.target.value as ModeType })
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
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
                  </div>

                  <div>
                    <label
                      htmlFor={`act-dist-${act.id}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Distance (km, 0–200)
                    </label>
                    <input
                      id={`act-dist-${act.id}`}
                      type="number"
                      min={0}
                      max={200}
                      step="0.5"
                      value={act.distance_km}
                      onChange={(e) =>
                        updateActivity(idx, { distance_km: Number(e.target.value) || 0 })
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`act-occ-${act.id}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Occupancy (1–8)
                    </label>
                    <input
                      id={`act-occ-${act.id}`}
                      type="number"
                      min={1}
                      max={8}
                      value={act.occupancy}
                      onChange={(e) =>
                        updateActivity(idx, { occupancy: Number(e.target.value) || 1 })
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>

                  <div className="flex items-end justify-between gap-2">
                    <label className="inline-flex min-h-[36px] items-center gap-2 text-sm text-slate-800">
                      <input
                        type="checkbox"
                        checked={act.flexible}
                        onChange={(e) => updateActivity(idx, { flexible: e.target.checked })}
                        className="h-4 w-4"
                      />
                      <span>Flexible</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => removeActivity(idx)}
                      aria-label={`Remove ${act.label}`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-800 hover:bg-red-50"
                    >
                      <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting || !city || !snapshot}
              className="min-h-[44px] rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {submitting ? t.common.loading : "Generate Safe Low-Emission Plan"}
            </button>
          </div>
        </section>
      </form>

      {plan && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">Proposed Routine &amp; Alternatives</h2>
            <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              Explanation mode: {plan.explanations.mode}
            </span>
          </div>
          <p className="text-sm text-slate-700">{plan.explanations.summary}</p>

          {plan.recommendations.length === 0 ? (
            <p className="text-sm text-slate-600">
              No feasible changes were needed; your original schedule is preserved.
            </p>
          ) : (
            <div className="space-y-3">
              {plan.recommendations.map((rec) => {
                const accepted = acceptedActionIds.includes(rec.action_id);
                return (
                  <article
                    key={rec.action_id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {rec.catalog_action_id}: {rec.proposed_activity.label}
                        </h3>
                        <p className="mt-1 text-sm text-slate-800">{rec.reason}</p>
                        <p className="mt-1 text-xs text-slate-700">
                          <strong>Trade-off:</strong> {rec.tradeoff}
                        </p>
                        <p className="mt-1 text-xs text-amber-900">
                          <strong>Caution:</strong> {rec.caution}
                        </p>
                      </div>
                      <label className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold">
                        <input
                          type="checkbox"
                          checked={accepted}
                          onChange={() => handleToggleAccept(rec.action_id)}
                          className="h-4 w-4"
                        />
                        <span>{accepted ? "Accepted" : "Rejected"}</span>
                      </label>
                    </div>
                  </article>
                );
              })}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={savingImpact}
                  onClick={() => void handleSaveAccepted()}
                  className="min-h-[44px] rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {savingImpact ? t.common.loading : "Save Accepted Changes"}
                </button>
                <Link
                  href="/impact"
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-teal-700 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100"
                >
                  Open Impact Lab
                </Link>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
