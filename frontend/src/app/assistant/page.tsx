"use client";

import React, { useState } from "react";
import { Send, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/lib/context/AppContext";
import type { ChatTurn } from "@/lib/types";

interface TranscriptEntry extends ChatTurn {
  id: string;
  mode?: string;
  actionIds?: string[];
  metricIds?: string[];
  unsupported?: boolean;
}

const SUGGESTED_QUESTIONS = [
  "Why does carpooling help without moving my school drop-off time?",
  "Why is indoor exercise suggested instead of an outdoor run?",
  "How should I ventilate my kitchen when cooking with gas during high smog?",
];

export default function AssistantPage() {
  const { city, snapshot, plan, handleApiError, t } = useApp();

  const [question, setQuestion] = useState("");
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setError(null);
    const userTurn: TranscriptEntry = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    const historyPayload: ChatTurn[] = transcript
      .slice(-6)
      .map((entry) => ({ role: entry.role, text: entry.text }));

    setTranscript((prev) => [...prev, userTurn]);
    setQuestion("");

    try {
      const res = await api.askAssistant({
        question: trimmed,
        plan_id: plan?.plan_id ?? null,
        history: historyPayload,
      });
      const assistantTurn: TranscriptEntry = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: res.answer,
        mode: res.mode,
        actionIds: res.action_ids,
        metricIds: res.metric_ids,
        unsupported: res.unsupported,
      };
      setTranscript((prev) => [...prev, assistantTurn]);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t.nav.assistant}</h1>
          <p className="text-sm text-slate-600">{t.safety.noDiagnosis}</p>
        </div>
        {transcript.length > 0 && (
          <button
            type="button"
            onClick={() => setTranscript([])}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Trash2 aria-hidden="true" className="h-4 w-4" />
            <span>Clear Chat</span>
          </button>
        )}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
        <strong>Grounded Context:</strong>{" "}
        {city ? `${city.name} (${snapshot?.aqi.category ?? "loading"})` : "Default demo city"} ·{" "}
        {plan ? `Active Plan (${plan.recommendations.length} actions)` : "No routine plan yet"}
      </section>

      <section aria-label="Suggested questions" className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => void sendQuestion(q)}
            className="min-h-[36px] rounded-full border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-950 hover:bg-teal-100 disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      <section
        aria-label="Conversation transcript"
        aria-live="polite"
        className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
      >
        {transcript.length === 0 ? (
          <p className="text-sm text-slate-600">
            Ask a question about your air dashboard, routine alternatives, or healthy home steps.
          </p>
        ) : (
          transcript.map((entry) => (
            <article
              key={entry.id}
              className={`rounded-lg border p-4 text-sm ${
                entry.role === "user"
                  ? "border-slate-200 bg-slate-50 text-slate-900"
                  : "border-teal-200 bg-teal-50 text-slate-900"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-600">
                <span>{entry.role === "user" ? "You" : "SmogWise Assistant"}</span>
                {entry.mode && (
                  <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-xs">
                    {entry.mode === "rule_based" ? "Rule-based fallback" : "Gemini"}
                  </span>
                )}
              </div>
              <p className="mt-1 whitespace-pre-wrap">{entry.text}</p>
              {entry.actionIds && entry.actionIds.length > 0 && (
                <p className="mt-2 text-xs text-slate-700">
                  <strong>Referenced actions:</strong> {entry.actionIds.join(", ")}
                </p>
              )}
            </article>
          ))
        )}
        {loading && (
          <p role="status" className="text-sm text-slate-600">
            {t.common.loading}
          </p>
        )}
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(question);
        }}
        className="flex flex-col gap-2 sm:flex-row"
      >
        <label htmlFor="assistant-input" className="sr-only">
          Ask SmogWise Assistant
        </label>
        <input
          id="assistant-input"
          type="text"
          required
          maxLength={1000}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask why an alternative is suggested or how to reduce exposure..."
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base"
        />
        <button
          type="submit"
          disabled={loading || question.trim().length === 0}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          <Send aria-hidden="true" className="h-4 w-4" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}
