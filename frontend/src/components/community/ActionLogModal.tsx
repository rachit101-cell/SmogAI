"use client";

import React, { useEffect } from "react";
import type { ChallengeItem } from "@/lib/types";

interface ActionLogModalProps {
  challenge: ChallengeItem;
  logDate: string;
  setLogDate: (val: string) => void;
  roundTripKm: number;
  setRoundTripKm: (val: number) => void;
  occupancy: number;
  setOccupancy: (val: number) => void;
  soloCarsDisplaced: number;
  setSoloCarsDisplaced: (val: number) => void;
  tripRef: string;
  setTripRef: (val: string) => void;
  avoidedKm: number;
  setAvoidedKm: (val: number) => void;
  vehicleType: string;
  setVehicleType: (val: string) => void;
  idlingMinutes: number;
  setIdlingMinutes: (val: number) => void;
  safelyParked: boolean;
  setSafelyParked: (val: boolean) => void;
  noSafetyCriticalNeed: boolean;
  setNoSafetyCriticalNeed: (val: boolean) => void;
  busy: boolean;
  loadingLabel: string;
  cancelLabel: string;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export function ActionLogModal({
  challenge,
  logDate,
  setLogDate,
  roundTripKm,
  setRoundTripKm,
  occupancy,
  setOccupancy,
  soloCarsDisplaced,
  setSoloCarsDisplaced,
  tripRef,
  setTripRef,
  avoidedKm,
  setAvoidedKm,
  vehicleType,
  setVehicleType,
  idlingMinutes,
  setIdlingMinutes,
  safelyParked,
  setSafelyParked,
  noSafetyCriticalNeed,
  setNoSafetyCriticalNeed,
  busy,
  loadingLabel,
  cancelLabel,
  onSubmit,
  onClose,
}: ActionLogModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const idlingSubmitDisabled =
    challenge.template_id === "reduce_idling" && (!safelyParked || !noSafetyCriticalNeed);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Log action for ${challenge.title}`}
      className="rounded-xl border border-teal-300 bg-white p-5 shadow-md"
    >
      <h3 className="text-lg font-bold text-slate-900">Log Action: {challenge.title}</h3>
      <form onSubmit={onSubmit} className="mt-4 space-y-3">
        <div>
          <label htmlFor="log-date" className="block text-sm font-medium text-slate-800">
            Date
          </label>
          <input
            id="log-date"
            type="date"
            value={logDate}
            min={challenge.start_date}
            max={challenge.end_date}
            onChange={(e) => setLogDate(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>

        {challenge.template_id === "carpool" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cp-km" className="block text-xs font-semibold text-slate-700">
                Round-trip km (0.1–200)
              </label>
              <input
                id="cp-km"
                type="number"
                step="0.1"
                min={0.1}
                max={200}
                value={roundTripKm}
                onChange={(e) => setRoundTripKm(Number(e.target.value) || 0.1)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cp-occ" className="block text-xs font-semibold text-slate-700">
                Occupancy (2–8)
              </label>
              <input
                id="cp-occ"
                type="number"
                min={2}
                max={8}
                value={occupancy}
                onChange={(e) => setOccupancy(Number(e.target.value) || 2)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cp-cars" className="block text-xs font-semibold text-slate-700">
                Solo cars displaced (1–7)
              </label>
              <input
                id="cp-cars"
                type="number"
                min={1}
                max={7}
                value={soloCarsDisplaced}
                onChange={(e) => setSoloCarsDisplaced(Number(e.target.value) || 1)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cp-ref" className="block text-xs font-semibold text-slate-700">
                Shared trip reference
              </label>
              <input
                id="cp-ref"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={tripRef}
                onChange={(e) => setTripRef(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
        )}

        {challenge.template_id === "avoid_trips" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="at-km" className="block text-xs font-semibold text-slate-700">
                Avoided km (0.1–200)
              </label>
              <input
                id="at-km"
                type="number"
                step="0.1"
                min={0.1}
                max={200}
                value={avoidedKm}
                onChange={(e) => setAvoidedKm(Number(e.target.value) || 0.1)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="at-veh" className="block text-xs font-semibold text-slate-700">
                Baseline Vehicle
              </label>
              <select
                id="at-veh"
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="car">Car</option>
                <option value="two_wheeler">Two-Wheeler</option>
              </select>
            </div>
          </div>
        )}

        {challenge.template_id === "reduce_idling" && (
          <div className="space-y-2.5">
            <div>
              <label htmlFor="idle-min" className="block text-xs font-semibold text-slate-700">
                Idling minutes avoided (1–120)
              </label>
              <input
                id="idle-min"
                type="number"
                min={1}
                max={120}
                value={idlingMinutes}
                onChange={(e) => setIdlingMinutes(Number(e.target.value) || 1)}
                className="mt-1 w-40 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-800">
              <input
                type="checkbox"
                checked={safelyParked}
                onChange={(e) => setSafelyParked(e.target.checked)}
                className="h-4 w-4"
              />
              <span>Confirm vehicle was safely parked (not in an active traffic lane).</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-800">
              <input
                type="checkbox"
                checked={noSafetyCriticalNeed}
                onChange={(e) => setNoSafetyCriticalNeed(e.target.checked)}
                className="h-4 w-4"
              />
              <span>Confirm no safety-critical climate, defrost, or medical need to idle.</span>
            </label>
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <button
            type="submit"
            disabled={busy || idlingSubmitDisabled}
            className="min-h-[40px] rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {busy ? loadingLabel : "Submit Log"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800"
          >
            {cancelLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
