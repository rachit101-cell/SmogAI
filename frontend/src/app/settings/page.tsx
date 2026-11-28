"use client";

import React, { useState } from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "@/lib/context/AppContext";

export default function SettingsPage() {
  const { language, setLanguage, appMode, deleteAllData, handleApiError, t } = useApp();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleDelete = async () => {
    setDeleting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await deleteAllData();
      setConfirmOpen(false);
      setStatusMsg("Session and associated household data deleted. A fresh anonymous session started.");
    } catch (err) {
      setErrorMsg(handleApiError(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t.nav.settings}</h1>
        <p className="text-sm text-slate-600">
          Manage language preferences, session privacy, and operational mode information.
        </p>
      </div>

      {statusMsg && (
        <div role="status" className="rounded-xl border border-teal-300 bg-teal-50 p-4 text-sm text-teal-950">
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {errorMsg}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-lg font-bold text-slate-900">{t.common.language}</h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setLanguage("en")}
            aria-pressed={language === "en"}
            className={`min-h-[44px] rounded-lg border px-4 py-2 text-sm font-semibold ${
              language === "en"
                ? "border-teal-700 bg-teal-700 text-white"
                : "border-slate-300 bg-white text-slate-800"
            }`}
          >
            {t.common.english}
          </button>
          <button
            type="button"
            onClick={() => setLanguage("hi")}
            aria-pressed={language === "hi"}
            className={`min-h-[44px] rounded-lg border px-4 py-2 text-sm font-semibold ${
              language === "hi"
                ? "border-teal-700 bg-teal-700 text-white"
                : "border-slate-300 bg-white text-slate-800"
            }`}
          >
            {t.common.hindi}
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-sm text-slate-700">
        <h2 className="text-lg font-bold text-slate-900">Mode &amp; Provenance</h2>
        <p>
          <strong>Current Mode:</strong>{" "}
          {appMode === "demo" ? t.demoModeBadge : t.liveModeBadge}
        </p>
        <p>{t.common.offlineDemoNote}</p>
        <p>{t.common.privacyNote}</p>
      </section>

      <section className="rounded-xl border border-red-200 bg-white p-5 space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Delete My Session &amp; Data</h2>
        <p className="text-sm text-slate-700">
          Permanently delete your anonymous session, saved household profile, routine plans, and
          community memberships/logs.
        </p>

        {!confirmOpen ? (
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-900 hover:bg-red-100"
          >
            <Trash2 aria-hidden="true" className="h-4 w-4" />
            <span>Delete My Data</span>
          </button>
        ) : (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm session deletion"
            className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950"
          >
            <p className="font-semibold">
              Are you sure? This permanently erases your current session and saved household data.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                className="min-h-[40px] rounded-md bg-red-800 px-4 py-2 text-xs font-semibold text-white hover:bg-red-900 disabled:opacity-50"
              >
                {deleting ? t.common.loading : t.common.confirm}
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[40px] rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800"
              >
                {t.common.cancel}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
