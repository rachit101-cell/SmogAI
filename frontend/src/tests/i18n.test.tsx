import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppProvider } from "@/lib/context/AppContext";
import { AppShell } from "@/components/AppShell";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}));

describe("Language switch rendering", () => {
  beforeEach(() => {
    window.localStorage.clear();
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

  it("switches navigation labels to Hindi when language toggle is clicked", () => {
    render(
      <AppProvider>
        <AppShell>
          <div>Content</div>
        </AppShell>
      </AppProvider>
    );

    expect(screen.getAllByText("Air Dashboard").length).toBeGreaterThan(0);

    const hindiBtn = screen.getAllByRole("button", { name: /हिन्दी|Hindi/i })[0]!;
    fireEvent.click(hindiBtn);

    expect(screen.getAllByText("वायु डैशबोर्ड").length).toBeGreaterThan(0);
    expect(document.documentElement.lang).toBe("hi");
  });
});
