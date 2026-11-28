"use client";

import React from "react";
import { MapPin } from "lucide-react";
import { DEMO_NEW_DELHI, useApp } from "../lib/context/AppContext";
import type { CityMatch } from "../lib/types";

interface CitySelectorProps {
  onSelected?: (city: CityMatch) => void;
  compact?: boolean;
}

export function CitySelector({ onSelected, compact = false }: CitySelectorProps) {
  const { city, selectCity, t } = useApp();
  const activeCity = city ?? DEMO_NEW_DELHI;

  const handlePick = () => {
    selectCity(DEMO_NEW_DELHI);
    onSelected?.(DEMO_NEW_DELHI);
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          {t.common.selectCity}
        </p>
        <p className="mt-1 flex items-center gap-2 text-base font-semibold text-slate-900">
          <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-teal-700" />
          <span>
            {activeCity.name} — {activeCity.region}, {activeCity.country} ({activeCity.timezone})
          </span>
        </p>
      </div>
      {!compact && (
        <button
          type="button"
          onClick={handlePick}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-teal-700 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100"
        >
          <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>{t.common.tryDemoCity}</span>
        </button>
      )}
    </div>
  );
}
