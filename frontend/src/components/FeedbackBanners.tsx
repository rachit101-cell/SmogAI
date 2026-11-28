"use client";

import React from "react";
import Link from "next/link";

export function ErrorBanner({
  message,
  onRetry,
  retryLabel,
}: {
  message: string | null;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"
    >
      <span>{message}</span>
      {onRetry && retryLabel && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[36px] rounded-lg bg-red-800 px-3 py-1.5 text-xs font-semibold text-white"
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function StatusBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="rounded-xl border border-teal-300 bg-teal-50 p-4 text-sm text-teal-950"
    >
      {message}
    </div>
  );
}

export function MissingCityBanner({
  message,
  linkLabel,
  linkHref = "/dashboard",
}: {
  message: string;
  linkLabel: string;
  linkHref?: string;
}) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
      {message}{" "}
      <Link href={linkHref} className="font-semibold underline">
        {linkLabel}
      </Link>
    </div>
  );
}
