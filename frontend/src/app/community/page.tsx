"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ErrorBanner, StatusBanner } from "@/components/FeedbackBanners";
import { ActionLogModal } from "@/components/community/ActionLogModal";
import { ChallengeCard } from "@/components/community/ChallengeCard";
import { CommunityHeaderCard } from "@/components/community/CommunityHeaderCard";
import { CommunityOnboarding } from "@/components/community/CommunityOnboarding";
import { PublishChallengeForm } from "@/components/community/PublishChallengeForm";
import { api } from "@/lib/api";
import { buildActionFields, type ChallengeLogsMap } from "@/lib/community";
import { DEMO_NEW_DELHI, useApp } from "@/lib/context/AppContext";
import type { ChallengeItem, ChallengeTemplate, CommunitySummary } from "@/lib/types";

export default function CommunityPage() {
  const { city, sessionReady, handleApiError, t } = useApp();
  const activeCity = city || DEMO_NEW_DELHI;

  const [community, setCommunity] = useState<CommunitySummary | null>(null);
  const [templates, setTemplates] = useState<ChallengeTemplate[]>([]);
  const [challenges, setChallenges] = useState<ChallengeItem[]>([]);
  const [myLogsByChallenge, setMyLogsByChallenge] = useState<ChallengeLogsMap>({});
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
  const [safelyParked, setSafelyParked] = useState(true);
  const [noSafetyCriticalNeed, setNoSafetyCriticalNeed] = useState(true);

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
        const chRes = await api.listChallenges(myRes.community.community_id);
        setChallenges(chRes.challenges);
        const logMap: ChallengeLogsMap = {};
        await Promise.all(
          chRes.challenges
            .filter((c) => c.enrolled)
            .map(async (c) => {
              const lRes = await api.listMyLogs(c.challenge_id);
              logMap[c.challenge_id] = lRes.logs;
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
      const res = await api.rotateInvite(community.community_id);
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
      await api.createChallenge(community.community_id, {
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
        safelyParked,
        noSafetyCriticalNeed,
      });
      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `key-${Date.now()}`;
      await api.logChallengeAction(loggingChallenge.challenge_id, {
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
        await api.deleteCommunity(community.community_id);
        setNotice("Community deleted.");
      } else {
        await api.leaveCommunity(community.community_id);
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

      <ErrorBanner message={error} />
      <StatusBanner message={notice} />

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
          <CommunityHeaderCard
            community={community}
            latestInviteCode={latestInviteCode}
            confirmAction={confirmAction}
            busy={busy}
            confirmLabel={t.common.confirm}
            cancelLabel={t.common.cancel}
            onRotateInvite={() => void handleRotateInvite()}
            onRequestConfirm={setConfirmAction}
            onConfirmAction={() => void handleConfirmLeaveOrDelete()}
            onCancelConfirm={() => setConfirmAction(null)}
          />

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
                    key={ch.challenge_id}
                    challenge={ch}
                    myLogs={myLogsByChallenge[ch.challenge_id] || []}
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
              safelyParked={safelyParked}
              setSafelyParked={setSafelyParked}
              noSafetyCriticalNeed={noSafetyCriticalNeed}
              setNoSafetyCriticalNeed={setNoSafetyCriticalNeed}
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
