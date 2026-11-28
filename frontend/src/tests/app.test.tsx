import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { AppProvider } from "@/lib/context/AppContext";
import { CitySelector } from "@/components/CitySelector";
import HomePage from "@/app/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}));

describe("SmogWise AI frontend core", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        status: "ok",
        version: "1.0.0",
        mode: "demo",
        session_id: "sess-1",
        csrf_token: "csrf-1",
        expires_at: "2026-12-01T00:00:00Z",
        profile: null,
        revision: 0,
      }),
    }) as unknown as typeof fetch;
  });

  it("provides complete English and Hindi dictionaries", () => {
    const en = getDictionary("en");
    const hi = getDictionary("hi");
    expect(en.appName).toBe("SmogWise AI");
    expect(hi.nav.dashboard).toBe("वायु डैशबोर्ड");
    expect(hi.safety.noDiagnosis).toContain("चिकित्सा निदान नहीं");
  });

  it("renders home page with offline demo mode badge and try demo city button", () => {
    render(
      <AppProvider>
        <HomePage />
      </AppProvider>
    );
    expect(screen.getByText("SmogWise AI")).toBeInTheDocument();
    expect(screen.getByText("Offline Demo Mode")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /New Delhi/i })
    ).toBeInTheDocument();
  });

  it("selects New Delhi in CitySelector", () => {
    const onSelected = vi.fn();
    const { container } = render(
      <AppProvider>
        <CitySelector onSelected={onSelected} />
      </AppProvider>
    );
    // Scope query to this render's container to avoid cross-test DOM leakage
    const demoBtn = within(container).getAllByRole("button", {
      name: /New Delhi/i,
    })[0]!;
    fireEvent.click(demoBtn);
    expect(onSelected).toHaveBeenCalledTimes(1);
    const firstCall = onSelected.mock.calls[0];
    expect(firstCall?.[0]?.city_id).toBe("demo:new-delhi");
  });
});
