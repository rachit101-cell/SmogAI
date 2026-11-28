"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import { api } from "@/lib/api";
import { DEMO_NEW_DELHI, useApp } from "@/lib/context/AppContext";
import type {
  ActionLogItem,
  ChallengeItem,
  ChallengeTemplate,
  CommunitySummary,
} from "@/lib/types";

export default function CommunityPage() {
  const { city, sessionReady, handleApiError, t } = useApp();
  const activeCity = city || DEMO_NEW_DELHI;

  const [community, setCommunity] = useState<CommunitySummary | null>(null);
  const [templates, setTemplates] = useState<ChallengeTemplate[]>([]);
  const [challenges, setChallenges] = useState<ChallengeItem[]>([]);
  const [myLogsByChallenge, setMyLogsByChallenge] = useState<Record<string, ActionLogItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create / Join forms
  const [communityName, setCommunityName] = useState("");
  const [inviteInput, setInviteInput] = useState("");
  const [latestInviteCode, setLatestInviteCode] = useState<string | null>(null);

  // Publish challenge form (owner)
  const [selectedTemplateId, setSelectedTemplateId] = useState("carpool");
  const todayIso = new Date().toISOString().slice(0, 10);
  const nextWeekIso = new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(nextWeekIso);

  // Log dialog / inline panel
  const [loggingChallenge, setLoggingChallenge] = useState<ChallengeItem | null>(null);
  const [logDate, setLogDate] = useState(todayIso);
  const [roundTripKm, setRoundTripKm] = useState(12);
  const [occupancy, setOccupancy] = useState(2);
  const [soloCarsDisplaced, setSoloCarsDisplaced] = useState(1);
  const [tripRef, setTripRef] = useState("morning-school-run");
  const [avoidedKm, setAvoidedKm] = useState(5);
  const [vehicleType, setVehicleType] = useState("car");
  const [idlingMinutes, setIdlingMinutes] = useState(5);

  // Destructive confirmation state
  const [confirmAction, setConfirmAction] = useState<"leave" | "delete" | null>(null);

  const loadCommunityState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tplRes, myRes] = await Promise.all([
        api.getChallengeTemplates(),
        api.getMyCommunity(),
      ]);
      setTemplates(tplRes.templates);
      setCommunity(myRes.community);
      if (myRes.community) {
        const chRes = await api.listChallenges(myRes.community.id);
        setChallenges(chRes.challenges);
        const logMap: Record<string, ActionLogItem[]> = {};
        await Promise.all(
          chRes.challenges
            .filter((c) => c.enrolled)
            .map(async (c) => {
              const lRes = await api.listMyLogs(c.id);
              logMap[c.id] = lRes.logs;
            })
        );
        setMyLogsByChallenge(logMap);
      } else {
        setChallenges([]);
        setMyLogsByChallenge({});
      }
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    if (!sessionReady) return;
    void loadCommunityState();
  }, [sessionReady, loadCommunityState]);

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (communityName.trim().length < 3) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.createCommunity({
        name: communityName.trim(),
        city_id: activeCity.city_id,
        city_timezone: activeCity.timezone,
      });
      setCommunity(res.community);
      setLatestInviteCode(res.invite_code);
      setCommunityName("");
      setNotice("Community created. Share the expiring invite code below with neighbors.");
      await loadCommunityState();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inviteInput.trim().length < 8) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.joinCommunity(inviteInput.trim());
      setInviteInput("");
      setNotice("Joined community successfully.");
      await loadCommunityState();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRotateInvite = async () => {
    if (!community) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.rotateInvite(community.id);
      setLatestInviteCode(res.invite_code);
      setNotice("Invite code rotated; previous codes are invalidated.");
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePublishChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!community) return;
    setBusy(true);
    setError(null);
    try {
      await api.createChallenge(community.id, {
        template_id: selectedTemplateId,
        start_date: startDate,
        end_date: endDate,
      });
      setNotice("Challenge published from approved template.");
      await loadCommunityState();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEnroll = async (challengeId: string) => {
    setBusy(true);
    setError(null);
    try {
      await api.enrollChallenge(challengeId);
      setNotice("Enrolled in challenge.");
      await loadCommunityState();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggingChallenge) return;
    setBusy(true);
    setError(null);
    try {
      let fields: Record<string, unknown> = {};
      if (loggingChallenge.template_id === "carpool") {
        fields = {
          round_trip_km: roundTripKm,
          occupancy,
          solo_cars_displaced: soloCarsDisplaced,
          shared_trip_ref: tripRef,
          designated_reporter: true,
        };
      } else if (loggingChallenge.template_id === "avoid_trips") {
        fields = {
          avoided_km: avoidedKm,
          vehicle_type: vehicleType,
          not_replaced: true,
        };
      } else if (loggingChallenge.template_id === "reduce_idling") {
        fields = { minutes: idlingMinutes };
      } else {
        fields = { confirmed: true };
      }

      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `key-${Date.now()}`;

      await api.logChallengeAction(loggingChallenge.id, {
        date: logDate,
        idempotency_key: idempotencyKey,
        fields,
      });
      setLoggingChallenge(null);
      setNotice("Action logged.");
      await loadCommunityState();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLog = async (logId: string) => {
    setBusy(true);
    setError(null);
    try {
      await api.deleteMyLog(logId);
      setNotice("Log removed and aggregates recomputed.");
      await loadCommunityState();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmLeaveOrDelete = async () => {
    if (!community || !confirmAction) return;
    setBusy(true);
    setError(null);
    try {
      if (confirmAction === "delete") {
        await api.deleteCommunity(community.id);
        setNotice("Community deleted.");
      } else {
        await api.leaveCommunity(community.id);
        setNotice("Left community and deleted personal logs.");
      }
      setConfirmAction(null);
      setLatestInviteCode(null);
      await loadCommunityState();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t.nav.community}</h1>
        <p className="text-sm text-slate-600">
          Invite-only neighborhood challenges with duplicate-safe logging and k≥5 privacy protection.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-xl border border-teal-300 bg-teal-50 p-4 text-sm text-teal-950">
          {notice}
        </div>
      )}

      {loading && (
        <p role="status" className="text-sm text-slate-600">
          {t.common.loading}
        </p>
      )}

      {!loading && !community && (
        <div className="grid gap-6 md:grid-cols-2">
          <form
            onSubmit={(e) => void handleCreateCommunity(e)}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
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
            onSubmit={(e) => void handleJoinCommunity(e)}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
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
      )}

      {community && (
        <div className="space-y-6">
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
                  <strong>k≥{community.privacy_threshold}</strong>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {community.role === "owner" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRotateInvite()}
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    Rotate Invite Code
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmAction(community.role === "owner" ? "delete" : "leave")}
                  className="min-h-[40px] rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-semibold text-red-800 hover:bg-red-50"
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
                    onClick={() => void handleConfirmLeaveOrDelete()}
                    className="min-h-[36px] rounded-md bg-red-800 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {t.common.confirm}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="min-h-[36px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    {t.common.cancel}
                  </button>
                </div>
              </div>
            )}
          </section>

          {community.role === "owner" && (
            <form
              onSubmit={(e) => void handlePublishChallenge(e)}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <h3 className="text-base font-bold text-slate-900">
                Publish Approved Challenge (Owner)
              </h3>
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
          )}

          <section className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Community Challenges</h3>
            {challenges.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
                No challenges published yet.
              </p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {challenges.map((ch) => {
                  const myLogs = myLogsByChallenge[ch.id] || [];
                  return (
                    <article
                      key={ch.id}
                      className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
                    >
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
                            onClick={() => setLoggingChallenge(ch)}
                            className="min-h-[36px] rounded-md bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                          >
                            Log Action
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleEnroll(ch.id)}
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
                              <strong>Actions:</strong> {ch.aggregate.action_count} ·{" "}
                              <strong>Total:</strong> {ch.aggregate.total_quantity}{" "}
                              {ch.aggregate.unit}
                            </p>
                            {ch.aggregate.estimated_co2_saved_kg !== null &&
                              ch.aggregate.estimated_co2_saved_kg !== undefined && (
                                <p>
                                  <strong>Illustrative CO2 Saved:</strong>{" "}
                                  {ch.aggregate.estimated_co2_saved_kg} kg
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
                                  onClick={() => void handleDeleteLog(lg.id)}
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
                })}
              </div>
            )}
          </section>

          {loggingChallenge && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Log action for ${loggingChallenge.title}`}
              className="rounded-xl border border-teal-300 bg-white p-5 shadow-md"
            >
              <h3 className="text-lg font-bold text-slate-900">
                Log Action: {loggingChallenge.title}
              </h3>
              <form onSubmit={(e) => void handleLogSubmit(e)} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="log-date" className="block text-sm font-medium text-slate-800">
                    Date
                  </label>
                  <input
                    id="log-date"
                    type="date"
                    value={logDate}
                    min={loggingChallenge.start_date}
                    max={loggingChallenge.end_date}
                    onChange={(e) => setLogDate(e.target.value)}
                    className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>

                {loggingChallenge.template_id === "carpool" && (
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
                        minLength={3}
                        maxLength={60}
                        value={tripRef}
                        onChange={(e) => setTripRef(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                )}

                {loggingChallenge.template_id === "avoid_trips" && (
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

                {loggingChallenge.template_id === "reduce_idling" && (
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
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    {busy ? t.common.loading : "Submit Log"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoggingChallenge(null)}
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800"
                  >
                    {t.common.cancel}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
