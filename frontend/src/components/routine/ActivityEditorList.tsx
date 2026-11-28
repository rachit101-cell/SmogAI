"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { ActivityInput, ModeType, SettingType } from "@/lib/types";

interface ActivityEditorListProps {
  activities: ActivityInput[];
  onAdd: () => void;
  onUpdate: (idx: number, patch: Partial<ActivityInput>) => void;
  onRemove: (idx: number) => void;
  submitting: boolean;
  canSubmit: boolean;
  loadingLabel: string;
}

function formatMinute(mins: number): string {
  const h = Math.floor(mins / 60)
    .toString()
    .padStart(2, "0");
  const m = (mins % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}

export function ActivityEditorList({
  activities,
  onAdd,
  onUpdate,
  onRemove,
  submitting,
  canSubmit,
  loadingLabel,
}: ActivityEditorListProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900">
          Daily Activities ({activities.length}/20)
        </h2>
        <button
          type="button"
          onClick={onAdd}
          disabled={activities.length >= 20}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          <span>Add Activity</span>
        </button>
      </div>

      <div className="mt-4 space-y-4">
        {activities.map((act, idx) => (
          <div key={act.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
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
                  onChange={(e) => onUpdate(idx, { label: e.target.value })}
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
                  onChange={(e) => onUpdate(idx, { start_minute: Number(e.target.value) || 0 })}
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
                  onChange={(e) => onUpdate(idx, { duration_min: Number(e.target.value) || 5 })}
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
                  onChange={(e) => onUpdate(idx, { setting: e.target.value as SettingType })}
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
                  onChange={(e) => onUpdate(idx, { mode: e.target.value as ModeType })}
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
                  onChange={(e) => onUpdate(idx, { distance_km: Number(e.target.value) || 0 })}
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
                  onChange={(e) => onUpdate(idx, { occupancy: Number(e.target.value) || 1 })}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>

              <div className="flex items-end justify-between gap-2">
                <label className="inline-flex min-h-[36px] items-center gap-2 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    checked={act.flexible}
                    onChange={(e) => onUpdate(idx, { flexible: e.target.checked })}
                    className="h-4 w-4"
                  />
                  <span>Flexible</span>
                </label>
                <button
                  type="button"
                  onClick={() => onRemove(idx)}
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
          disabled={submitting || !canSubmit}
          className="min-h-[44px] rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          {submitting ? loadingLabel : "Generate Safe Low-Emission Plan"}
        </button>
      </div>
    </section>
  );
}
