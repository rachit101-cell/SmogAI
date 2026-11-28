"use client";

import React from "react";
import { Users } from "lucide-react";
import type { CommunitySummary } from "@/lib/types";

interface CommunityHeaderCardProps {
  community: CommunitySummary;
  latestInviteCode: string | null;
  confirmAction: "leave" | "delete" | null;
  busy: boolean;
  confirmLabel: string;
  cancelLabel: string;
  onRotateInvite: () => void;
  onRequestConfirm: (action: "leave" | "delete") => void;
  onConfirmAction: () => void;
  onCancelConfirm: () => void;
}

export function CommunityHeaderCard({
  community,
  latestInviteCode,
  confirmAction,
  busy,
  confirmLabel,
  cancelLabel,
  onRotateInvite,
  onRequestConfirm,
  onConfirmAction,
  onCancelConfirm,
}: CommunityHeaderCardProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Users aria-hidden="true" className="h-5 w-5 text-teal-700" />
            <h2 className="text-xl font-bold text-slate-900">{community.name}</h2>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Role: <strong className="uppercase">{community.role}</strong> · Members:{" "}
            <strong>{community.member_count}</strong> · Privacy threshold:{" "}
            <strong>k≥5</strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {community.role === "owner" && (
            <button
              type="button"
              disabled={busy}
              onClick={onRotateInvite}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
            >
              Rotate Invite Code
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => onRequestConfirm(community.role === "owner" ? "delete" : "leave")}
            className="min-h-[40px] rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-50"
          >
            {community.role === "owner" ? "Delete Community" : "Leave Community"}
          </button>
        </div>
      </div>

      {latestInviteCode && (
        <div className="mt-4 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm">
          <span className="font-semibold text-teal-950">Current Invite Code: </span>
          <code className="rounded bg-white px-2 py-0.5 font-mono text-teal-900">
            {latestInviteCode}
          </code>
        </div>
      )}

      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm destructive action"
          className="mt-4 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950"
        >
          <p className="font-semibold">
            {confirmAction === "delete"
              ? "Permanently delete this community and all member challenges/logs?"
              : "Leave this community and delete your personal action logs?"}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onConfirmAction}
              className="min-h-[36px] rounded-md bg-red-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {confirmLabel}
            </button>
            <button
              type="button"
              onClick={onCancelConfirm}
              className="min-h-[36px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
            >
              {cancelLabel}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
