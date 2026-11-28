"use client";

import React from "react";
import type { ChallengeTemplate } from "@/lib/types";

interface PublishChallengeFormProps {
  templates: ChallengeTemplate[];
  selectedTemplateId: string;
  setSelectedTemplateId: (val: string) => void;
  startDate: string;
  setStartDate: (val: string) => void;
  endDate: string;
  setEndDate: (val: string) => void;
  busy: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function PublishChallengeForm({
  templates,
  selectedTemplateId,
  setSelectedTemplateId,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  busy,
  onSubmit,
}: PublishChallengeFormProps) {
  return (
    <form onSubmit={onSubmit} className="rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="text-base font-bold text-slate-900">Publish Approved Challenge (Owner)</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="tpl-select" className="block text-xs font-semibold text-slate-700">
            Challenge Template
          </label>
          <select
            id="tpl-select"
            value={selectedTemplateId}
            onChange={(e) => setSelectedTemplateId(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm"
          >
            {templates.map((tpl) => (
              <option key={tpl.template_id} value={tpl.template_id}>
                {tpl.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="ch-start" className="block text-xs font-semibold text-slate-700">
            Start Date
          </label>
          <input
            id="ch-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="ch-end" className="block text-xs font-semibold text-slate-700">
            End Date
          </label>
          <input
            id="ch-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={busy}
        className="mt-4 min-h-[40px] rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
      >
        Publish Challenge
      </button>
    </form>
  );
}
