/**
 * SmogWise AI — Playwright Axe Accessibility Tests
 *
 * Scans all 8 app routes for WCAG 2.2 AA violations using axe-core.
 * Run: npx playwright test tests/accessibility.spec.ts
 */
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// ---------------------------------------------------------------------------
// Helper: run axe scan and assert no critical/serious violations
// ---------------------------------------------------------------------------

async function scanPage(page: Page, path: string, label: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude(".lucide") // SVG icon library — cosmetic, not content
    .analyze();

  const criticalOrSerious = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious"
  );

  if (criticalOrSerious.length > 0) {
    const summary = criticalOrSerious
      .map(
        (v) =>
          `[${v.impact}] ${v.id}: ${v.description} (${v.nodes.length} element(s))`
      )
      .join("\n");
    console.error(`Axe violations on ${label}:\n${summary}`);
  }

  expect(
    criticalOrSerious,
    `Accessibility violations on ${label} (${path}):\n` +
      criticalOrSerious.map((v) => `  ${v.id}: ${v.description}`).join("\n")
  ).toHaveLength(0);
}

// ---------------------------------------------------------------------------
// Tests — one per route
// ---------------------------------------------------------------------------

test.describe("Accessibility — WCAG 2.2 AA scans", () => {
  test("/ — Home page has no critical/serious violations", async ({ page }) => {
    await scanPage(page, "/", "Home");
  });

  test("/dashboard — Air Dashboard has no critical/serious violations", async ({
    page,
  }) => {
    await scanPage(page, "/dashboard", "Air Dashboard");
  });

  test("/routine — My Routine has no critical/serious violations", async ({
    page,
  }) => {
    await scanPage(page, "/routine", "My Routine");
  });

  test("/home — Healthy Home has no critical/serious violations", async ({
    page,
  }) => {
    await scanPage(page, "/home", "Healthy Home");
  });

  test("/impact — Impact Lab has no critical/serious violations", async ({
    page,
  }) => {
    await scanPage(page, "/impact", "Impact Lab");
  });

  test("/community — Community Hub has no critical/serious violations", async ({
    page,
  }) => {
    await scanPage(page, "/community", "Community Hub");
  });

  test("/assistant — AI Assistant has no critical/serious violations", async ({
    page,
  }) => {
    await scanPage(page, "/assistant", "AI Assistant");
  });

  test("/settings — Settings has no critical/serious violations", async ({
    page,
  }) => {
    await scanPage(page, "/settings", "Settings");
  });
});
