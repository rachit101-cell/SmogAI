"use client";

import React from "react";
import { KeyRound, Plus } from "lucide-react";
import type { CityMatch } from "@/lib/types";

interface CommunityOnboardingProps {
  activeCity: CityMatch;
  communityName: string;
  setCommunityName: (val: string) => void;
  inviteInput: string;
  setInviteInput: (val: string) => void;
  busy: boolean;
  onCreateCommunity: (e: React.FormEvent) => void;
  onJoinCommunity: (e: React.FormEvent) => void;
}

export function CommunityOnboarding({
  activeCity,
  communityName,
  setCommunityName,
  inviteInput,
  setInviteInput,
  busy,
  onCreateCommunity,
  onJoinCommunity,
}: CommunityOnboardingProps) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <form
        onSubmit={onCreateCommunity}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Plus aria-hidden="true" className="h-5 w-5 text-teal-700" />
          <span>Create a Community</span>
        </h2>
        <p className="text-sm text-slate-600">
          City: <strong>{activeCity.name}</strong> ({activeCity.timezone})
        </p>
        <div>
          <label htmlFor="comm-name" className="block text-sm font-medium text-slate-800">
            Community Name (3–60 chars)
          </label>
          <input
            id="comm-name"
            type="text"
            required
            minLength={3}
            maxLength={60}
            value={communityName}
            onChange={(e) => setCommunityName(e.target.value)}
            placeholder="e.g., Green Park School Carpool"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          Create Community
        </button>
      </form>

      <form
        onSubmit={onJoinCommunity}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <KeyRound aria-hidden="true" className="h-5 w-5 text-teal-700" />
          <span>Join via Invite Code</span>
        </h2>
        <div>
          <label htmlFor="invite-code" className="block text-sm font-medium text-slate-800">
            Expiring Invite Code
          </label>
          <input
            id="invite-code"
            type="text"
            required
            minLength={8}
            maxLength={128}
            value={inviteInput}
            onChange={(e) => setInviteInput(e.target.value)}
            placeholder="Paste invite code..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] rounded-lg border border-teal-700 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-50"
        >
          Join Community
        </button>
      </form>
    </div>
  );
}
