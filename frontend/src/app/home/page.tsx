"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/lib/context/AppContext";
import type { BudgetBand, CookingType, HomeActionCard } from "@/lib/types";

export default function HealthyHomePage() {
  const {
    city,
    snapshot,
    language,
    profile,
    setProfileState,
    handleApiError,
    t,
  } = useApp();

  const [cookingType, setCookingType] = useState<CookingType>(profile?.cooking_type ?? "gas");
  const [exhaust, setExhaust] = useState<boolean>(profile?.exhaust ?? false);
  const [purifier, setPurifier] = useState<boolean>(profile?.purifier ?? false);
  const [budgetBand, setBudgetBand] = useState<BudgetBand>(profile?.budget_band ?? "no_cost");
  const [costFilter, setCostFilter] = useState<string>("all");

  const [cards, setCards] = useState<HomeActionCard[]>([]);
  const [mode, setMode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!city || !snapshot) {
      setError(t.common.noCitySelected);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const saved = await api.saveProfile({
        city_id: city.city_id,
        household_size: profile?.household_size ?? 3,
        sensitivity_flags: profile?.sensitivity_flags ?? [],
        budget_band: budgetBand,
        cooking_type: cookingType,
        exhaust,
        purifier,
        transport_options: profile?.transport_options ?? [],
        language,
      });
      setProfileState(saved.profile, saved.revision);

      const res = await api.getHomeAdvice({
        profile_revision: saved.revision,
        snapshot_id: snapshot.snapshot_id,
      });
      setCards(res.action_cards);
      setMode(res.mode);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const filteredCards =
    costFilter === "all" ? cards : cards.filter((c) => c.cost_band === costFilter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t.nav.healthyHome}</h1>
        <p className="text-sm text-slate-600">
          Practical indoor air quality guidance tailored to your cooking fuel, ventilation, and
          equipment. We never estimate indoor PM2.5 without sensor measurements.
        </p>
      </div>

      {!city && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          {t.common.noCitySelected}{" "}
          <Link href="/dashboard" className="font-semibold underline">
            {t.nav.dashboard}
          </Link>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-xl border border-slate-200 bg-white p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="home-cooking" className="block text-sm font-medium text-slate-800">
              Cooking Fuel
            </label>
            <select
              id="home-cooking"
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

          <div>
            <label htmlFor="home-budget" className="block text-sm font-medium text-slate-800">
              Budget Band
            </label>
            <select
              id="home-budget"
              value={budgetBand}
              onChange={(e) => setBudgetBand(e.target.value as BudgetBand)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
            >
              <option value="no_cost">No Cost Only</option>
              <option value="low_cost">Low Cost</option>
              <option value="moderate">Moderate</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-6">
          <label className="inline-flex items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={exhaust}
              onChange={(e) => setExhaust(e.target.checked)}
              className="h-4 w-4"
            />
            <span>Vented kitchen exhaust hood present</span>
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={purifier}
              onChange={(e) => setPurifier(e.target.checked)}
              className="h-4 w-4"
            />
            <span>True HEPA purifier available</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={loading || !city || !snapshot}
          className="mt-5 min-h-[44px] rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          {loading ? t.common.loading : "Get Healthy Home Advice"}
        </button>
      </form>

      {cards.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              Prioritized Indoor Actions ({mode})
            </h2>
            <div className="flex items-center gap-2">
              <label htmlFor="cost-filter" className="text-sm font-medium text-slate-700">
                Filter by cost:
              </label>
              <select
                id="cost-filter"
                value={costFilter}
                onChange={(e) => setCostFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="all">All</option>
                <option value="no_cost">No Cost</option>
                <option value="low_cost">Low Cost</option>
                <option value="moderate">Moderate</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {filteredCards.map((card) => (
              <article
                key={card.action_id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">{card.title}</h3>
                    <span className="shrink-0 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {card.cost_band.replace("_", " ")}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-teal-900">When: {card.when}</p>
                  <p className="text-sm text-slate-800">
                    <strong>How:</strong> {card.how}
                  </p>
                  <p className="text-sm text-slate-700">
                    <strong>Why:</strong> {card.reason}
                  </p>
                </div>
                <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <div className="flex items-start gap-2">
                    <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p>
                        <strong>Safety Note:</strong> {card.caution}
                      </p>
                      <p className="mt-1 text-slate-700">
                        Sources: {card.source_ids.join(", ")}
                      </p>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
