"use client";

import React from "react";
import Link from "next/link";
import type { PlanResponse } from "@/lib/types";

interface ProposedPlanSectionProps {
  plan: PlanResponse;
  acceptedActionIds: string[];
  onToggleAccept: (actionId: string) => void;
  onSaveAccepted: () => void;
  savingImpact: boolean;
  loadingLabel: string;
}

export function ProposedPlanSection({
  plan,
  acceptedActionIds,
  onToggleAccept,
  onSaveAccepted,
  savingImpact,
  loadingLabel,
}: ProposedPlanSectionProps) {
  return (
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
                      onChange={() => onToggleAccept(rec.action_id)}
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
              onClick={onSaveAccepted}
              className="min-h-[44px] rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {savingImpact ? loadingLabel : "Save Accepted Changes"}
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
  );
}
