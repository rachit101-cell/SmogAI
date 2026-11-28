"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarClock,
  Home,
  LayoutDashboard,
  MapPin,
  Menu,
  MessageSquare,
  Settings,
  ShieldCheck,
  Users,
  Wind,
  X,
} from "lucide-react";
import { useApp } from "../lib/context/AppContext";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    t,
    language,
    setLanguage,
    appMode,
    city,
    snapshot,
    sessionExpired,
    recoverSession,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const navItems = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/dashboard", label: t.nav.dashboard, icon: LayoutDashboard },
    { href: "/routine", label: t.nav.routine, icon: CalendarClock },
    { href: "/home", label: t.nav.healthyHome, icon: ShieldCheck },
    { href: "/impact", label: t.nav.impact, icon: BarChart3 },
    { href: "/community", label: t.nav.community, icon: Users },
    { href: "/assistant", label: t.nav.assistant, icon: MessageSquare },
    { href: "/settings", label: t.nav.settings, icon: Settings },
  ];

  const statusBadgeText =
    snapshot?.status === "stale"
      ? t.staleDataBadge
      : appMode === "demo" || snapshot?.status === "demo"
      ? t.demoModeBadge
      : t.liveModeBadge;

  const statusBadgeClass =
    snapshot?.status === "stale"
      ? "border-amber-400 bg-amber-50 text-amber-950"
      : appMode === "demo"
      ? "border-slate-300 bg-slate-100 text-slate-800"
      : "border-emerald-300 bg-emerald-50 text-emerald-950";

  return (
    <div className="min-h-screen lg:flex">
      <a href="#main-content" className="skip-link">
        {t.skipToContent}
      </a>

      {/* Desktop Sidebar — Deep Atmospheric Slate */}
      <aside
        aria-label="Primary Navigation"
        className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-800 lg:bg-slate-950 lg:text-slate-100"
      >
        <div className="border-b border-slate-800/80 px-5 py-5">
          <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
              <Wind aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="flex flex-col">
              <span className="text-base leading-tight">{t.appName}</span>
              <span className="text-[11px] font-medium text-teal-300">Delhi Clean-Air Hub</span>
            </span>
          </Link>
        </div>

        <nav aria-label="Main sections" className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-teal-700 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                }`}
              >
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4 text-xs leading-relaxed text-slate-400">
          {t.common.privacyNote}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-expanded={mobileOpen}
                aria-controls="mobile-nav-drawer"
                aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
                onClick={() => setMobileOpen((prev) => !prev)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 lg:hidden"
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
              <Link href="/" className="font-bold text-slate-900 lg:hidden">
                {t.appName}
              </Link>
              <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-800 sm:inline-flex">
                <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-teal-700" />
                <span>{city ? `${city.name}, ${city.country}` : t.common.selectCity}</span>
              </span>
              {snapshot?.aqi.value !== null && snapshot?.aqi.value !== undefined && (
                <span className="hidden items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 font-mono text-xs font-semibold text-rose-900 md:inline-flex">
                  AQI {snapshot.aqi.value}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${statusBadgeClass}`}
              >
                {statusBadgeText}
              </span>
              <div
                role="group"
                aria-label={t.common.language}
                className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setLanguage("en")}
                  aria-pressed={language === "en"}
                  className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    language === "en" ? "bg-white text-slate-900 shadow-xs" : "text-slate-700"
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage("hi")}
                  aria-pressed={language === "hi"}
                  className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    language === "hi" ? "bg-white text-slate-900 shadow-xs" : "text-slate-700"
                  }`}
                >
                  हिन्दी
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileOpen && (
            <nav
              id="mobile-nav-drawer"
              aria-label="Mobile sections"
              className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden"
            >
              <ul className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium ${
                          active
                            ? "bg-teal-700 text-white"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}
        </header>

        {sessionExpired && (
          <div
            role="alert"
            className="border-b border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          >
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
              <span>{t.common.sessionExpired}</span>
              <button
                type="button"
                onClick={() => void recoverSession()}
                className="min-h-[36px] rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-900"
              >
                {t.common.recoverSession}
              </button>
            </div>
          </div>
        )}

        <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-600 sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span>{t.safety.noDiagnosis}</span>
            <span>{t.common.privacyNote}</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
