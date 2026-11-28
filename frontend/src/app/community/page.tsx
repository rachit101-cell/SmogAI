"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Users } from "lucide-react";
import { ActionLogModal } from "@/components/community/ActionLogModal";
import { ChallengeCard } from "@/components/community/ChallengeCard";
import { CommunityOnboarding } from "@/components/community/CommunityOnboarding";
import { PublishChallengeForm } from "@/components/community/PublishChallengeForm";
import { api } from "@/lib/api";
import { DEMO_NEW_DELHI, useApp } from "@/lib/context/AppContext";
import type {
  ActionLogItem,
  ChallengeItem,
  ChallengeTemplate,
  CommunitySummary,
} from "@/lib/types";

function buildActionFields(
  templateId: string,
  values: {
    roundTripKm: number;
    occupancy: number;
    soloCarsDisplaced: number;
    tripRef: string;
    avoidedKm: number;
    vehicleType: string;
    idlingMinutes: number;
  }
): Record<string, unknown> {
  if (templateId === "carpool") {
    return {
      round_trip_km: values.roundTripKm,
      occupancy: values.occupancy,
      solo_cars_displaced: values.soloCarsDisplaced,
      shared_trip_ref: values.tripRef,
      designated_reporter: true,
    };
  }
  if (templateId === "avoid_trips") {
    return {
      avoided_km: values.avoidedKm,
      vehicle_type: values.vehicleType,
      not_replaced: true,
    };
  }
  if (templateId === "reduce_idling") {
    return { minutes: values.idlingMinutes };
  }
  return { confirmed: true };
}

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

  const [communityName, setCommunityName] = useState("");
  const [inviteInput, setInviteInput] = useState("");
  const [latestInviteCode, setLatestInviteCode] = useState<string | null>(null);

  const [selectedTemplateId, setSelectedTemplateId] = useState("carpool");
  const todayIso = new Date().toISOString().slice(0, 10);
  const nextWeekIso = new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(nextWeekIso);

  const [loggingChallenge, setLoggingChallenge] = useState<ChallengeItem | null>(null);
  const [logDate, setLogDate] = useState(todayIso);
  const [roundTripKm, setRoundTripKm] = useState(12);
  const [occupancy, setOccupancy] = useState(2);
  const [soloCarsDisplaced, setSoloCarsDisplaced] = useState(1);
  const [tripRef, setTripRef] = useState("morning-school-run");
  const [avoidedKm, setAvoidedKm] = useState(5);
  const [vehicleType, setVehicleType] = useState("car");
  const [idlingMinutes, setIdlingMinutes] = useState(5);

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
      const fields = buildActionFields(loggingChallenge.template_id, {
        roundTripKm,
        occupancy,
        soloCarsDisplaced,
        tripRef,
        avoidedKm,
        vehicleType,
        idlingMinutes,
      });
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
        <CommunityOnboarding
          activeCity={activeCity}
          communityName={communityName}
          setCommunityName={setCommunityName}
          inviteInput={inviteInput}
          setInviteInput={setInviteInput}
          busy={busy}
          onCreateCommunity={(e) => void handleCreateCommunity(e)}
          onJoinCommunity={(e) => void handleJoinCommunity(e)}
        />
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
            <PublishChallengeForm
              templates={templates}
              selectedTemplateId={selectedTemplateId}
              setSelectedTemplateId={setSelectedTemplateId}
              startDate={startDate}
              setStartDate={setStartDate}
              endDate={endDate}
              setEndDate={setEndDate}
              busy={busy}
              onSubmit={(e) => void handlePublishChallenge(e)}
            />
          )}

          <section className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Community Challenges</h3>
            {challenges.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
                No challenges published yet.
              </p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {challenges.map((ch) => (
                  <ChallengeCard
                    key={ch.id}
                    challenge={ch}
                    myLogs={myLogsByChallenge[ch.id] || []}
                    busy={busy}
                    onSelectForLog={setLoggingChallenge}
                    onEnroll={(id) => void handleEnroll(id)}
                    onDeleteLog={(logId) => void handleDeleteLog(logId)}
                  />
                ))}
              </div>
            )}
          </section>

          {loggingChallenge && (
            <ActionLogModal
              challenge={loggingChallenge}
              logDate={logDate}
              setLogDate={setLogDate}
              roundTripKm={roundTripKm}
              setRoundTripKm={setRoundTripKm}
              occupancy={occupancy}
              setOccupancy={setOccupancy}
              soloCarsDisplaced={soloCarsDisplaced}
              setSoloCarsDisplaced={setSoloCarsDisplaced}
              tripRef={tripRef}
              setTripRef={setTripRef}
              avoidedKm={avoidedKm}
              setAvoidedKm={setAvoidedKm}
              vehicleType={vehicleType}
              setVehicleType={setVehicleType}
              idlingMinutes={idlingMinutes}
              setIdlingMinutes={setIdlingMinutes}
              busy={busy}
              loadingLabel={t.common.loading}
              cancelLabel={t.common.cancel}
              onSubmit={(e) => void handleLogSubmit(e)}
              onClose={() => setLoggingChallenge(null)}
            />
          )}
        </div>
      )}
    </div>
  );
}
