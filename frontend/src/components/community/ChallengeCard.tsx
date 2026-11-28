"use client";

import React from "react";
import { ShieldCheck, Trash2 } from "lucide-react";
import type { ActionLogItem, ChallengeItem } from "@/lib/types";

interface ChallengeCardProps {
  challenge: ChallengeItem;
  myLogs: ActionLogItem[];
  busy: boolean;
  onSelectForLog: (ch: ChallengeItem) => void;
  onEnroll: (challengeId: string) => void;
  onDeleteLog: (logId: string) => void;
}

export function ChallengeCard({
  challenge: ch,
  myLogs,
  busy,
  onSelectForLog,
  onEnroll,
  onDeleteLog,
}: ChallengeCardProps) {
  return (
    <article className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-base font-bold text-slate-900">{ch.title}</h4>
          <p className="text-xs text-slate-600">
            {ch.start_date} to {ch.end_date}
          </p>
        </div>
        {ch.enrolled ? (
          <button
            type="button"
            onClick={() => onSelectForLog(ch)}
            className="min-h-[36px] rounded-md bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
          >
            Log Action
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => onEnroll(ch.id)}
            className="min-h-[36px] rounded-md border border-teal-700 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100"
          >
            Enroll
          </button>
        )}
      </div>

      <p className="text-sm text-slate-700">{ch.description}</p>
      <p className="text-xs text-slate-600">
        <strong>Instructions:</strong> {ch.instructions}
      </p>
      <p className="text-xs text-amber-900">
        <ShieldCheck aria-hidden="true" className="mr-1 inline h-3.5 w-3.5" />
        <strong>Safety:</strong> {ch.safety_notes}
      </p>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        {ch.aggregate.status === "suppressed" ? (
          <p className="text-slate-700">
            <strong>Collective Impact Suppressed:</strong>{" "}
            {ch.aggregate.message ||
              `Requires at least ${ch.aggregate.min_threshold} unique contributors (currently ${ch.aggregate.contributor_count}).`}
          </p>
        ) : (
          <div className="space-y-1 text-slate-800">
            <p>
              <strong>Contributors:</strong> {ch.aggregate.contributor_count} ·{" "}
              <strong>Actions:</strong> {ch.aggregate.action_count} · <strong>Total:</strong>{" "}
              {ch.aggregate.total_quantity} {ch.aggregate.unit}
            </p>
            {ch.aggregate.estimated_co2_saved_kg !== null &&
              ch.aggregate.estimated_co2_saved_kg !== undefined && (
                <p>
                  <strong>Illustrative CO2 Saved:</strong> {ch.aggregate.estimated_co2_saved_kg} kg
                </p>
              )}
          </div>
        )}
      </div>

      {myLogs.length > 0 && (
        <div className="border-t border-slate-200 pt-2">
          <p className="text-xs font-semibold text-slate-700">My Logged Actions</p>
          <ul className="mt-1 space-y-1">
            {myLogs.map((lg) => (
              <li
                key={lg.id}
                className="flex items-center justify-between gap-2 text-xs text-slate-700"
              >
                <span>
                  {lg.log_date}: {lg.quantity} {lg.unit}
                  {lg.estimated_co2_saved_kg !== null
                    ? ` (~${lg.estimated_co2_saved_kg} kg CO2)`
                    : ""}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteLog(lg.id)}
                  aria-label={`Delete log from ${lg.log_date}`}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-red-700 hover:bg-red-50"
                >
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}
