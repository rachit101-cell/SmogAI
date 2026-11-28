"use client";

import React from "react";
import type {
  BudgetBand,
  CookingType,
  SensitivityFlag,
  TransportOption,
} from "@/lib/types";

interface HouseholdProfileFieldsetProps {
  householdSize: number;
  setHouseholdSize: (size: number) => void;
  budgetBand: BudgetBand;
  setBudgetBand: (band: BudgetBand) => void;
  cookingType: CookingType;
  setCookingType: (type: CookingType) => void;
  sensitivityFlags: SensitivityFlag[];
  onToggleFlag: (flag: SensitivityFlag) => void;
  transportOptions: TransportOption[];
  onToggleTransport: (opt: TransportOption) => void;
  exhaust: boolean;
  setExhaust: (val: boolean) => void;
  purifier: boolean;
  setPurifier: (val: boolean) => void;
}

const SENSITIVITY_OPTIONS: SensitivityFlag[] = [
  "child",
  "older_adult",
  "respiratory_sensitivity",
];

const TRANSPORT_OPTIONS: TransportOption[] = [
  "carpool",
  "public_transit",
  "ev_cab",
  "remote_work",
  "walk_cycle",
];

export function HouseholdProfileFieldset({
  householdSize,
  setHouseholdSize,
  budgetBand,
  setBudgetBand,
  cookingType,
  setCookingType,
  sensitivityFlags,
  onToggleFlag,
  transportOptions,
  onToggleTransport,
  exhaust,
  setExhaust,
  purifier,
  setPurifier,
}: HouseholdProfileFieldsetProps) {
  return (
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
            {SENSITIVITY_OPTIONS.map((flag) => (
              <label key={flag} className="inline-flex items-center gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={sensitivityFlags.includes(flag)}
                  onChange={() => onToggleFlag(flag)}
                  className="h-4 w-4"
                />
                <span>{flag.replace(/_/g, " ")}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium text-slate-800">
            Available Commute Alternatives
          </legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {TRANSPORT_OPTIONS.map((opt) => (
              <label key={opt} className="inline-flex items-center gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={transportOptions.includes(opt)}
                  onChange={() => onToggleTransport(opt)}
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
  );
}
