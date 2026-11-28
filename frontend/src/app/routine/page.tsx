"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ActivityEditorList } from "@/components/routine/ActivityEditorList";
import { HouseholdProfileFieldset } from "@/components/routine/HouseholdProfileFieldset";
import { ProposedPlanSection } from "@/components/routine/ProposedPlanSection";
import { api } from "@/lib/api";
import { useApp } from "@/lib/context/AppContext";
import type {
  ActivityInput,
  BudgetBand,
  CookingType,
  ProfilePayload,
  SensitivityFlag,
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
    if (!profile) return;
    setHouseholdSize(profile.household_size);
    setSensitivityFlags(profile.sensitivity_flags);
    setBudgetBand(profile.budget_band);
    setCookingType(profile.cooking_type);
    setExhaust(profile.exhaust);
    setPurifier(profile.purifier);
    setTransportOptions(profile.transport_options);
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
      setPlan({ ...plan, proposed: updated.alternative, metrics: updated.metrics });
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
        <HouseholdProfileFieldset
          householdSize={householdSize}
          setHouseholdSize={setHouseholdSize}
          budgetBand={budgetBand}
          setBudgetBand={setBudgetBand}
          cookingType={cookingType}
          setCookingType={setCookingType}
          sensitivityFlags={sensitivityFlags}
          onToggleFlag={toggleFlag}
          transportOptions={transportOptions}
          onToggleTransport={toggleTransport}
          exhaust={exhaust}
          setExhaust={setExhaust}
          purifier={purifier}
          setPurifier={setPurifier}
        />

        <ActivityEditorList
          activities={activities}
          onAdd={addActivity}
          onUpdate={updateActivity}
          onRemove={removeActivity}
          submitting={submitting}
          canSubmit={Boolean(city && snapshot)}
          loadingLabel={t.common.loading}
        />
      </form>

      {plan && (
        <ProposedPlanSection
          plan={plan}
          acceptedActionIds={acceptedActionIds}
          onToggleAccept={handleToggleAccept}
          onSaveAccepted={() => void handleSaveAccepted()}
          savingImpact={savingImpact}
          loadingLabel={t.common.loading}
        />
      )}
    </div>
  );
}
