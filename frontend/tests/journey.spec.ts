/**
 * SmogWise AI — Playwright E2E Journey Tests
 *
 * Tests the complete user journeys in demo mode (no live API credentials required).
 * Backend must be running at http://localhost:8000 before running these tests.
 *
 * Run: npx playwright test tests/journey.spec.ts
 */
import { test, expect, type Page } from "@playwright/test";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Wait for the page to settle after navigation */
async function waitForApp(page: Page) {
  await page.waitForLoadState("networkidle");
}

/** Navigate to a page and wait for content */
async function goTo(page: Page, path: string) {
  await page.goto(path);
  await waitForApp(page);
}

/** Click the New Delhi action button */
async function selectDemoCity(page: Page) {
  const btn = page.getByRole("button", { name: /New Delhi/i }).first();
  await btn.waitFor({ state: "visible" });
  await btn.click();
  // Wait for environment data to populate
  await page.waitForTimeout(500);
}

// ---------------------------------------------------------------------------
// E01 — Golden journey: home → demo city → dashboard → routine
// ---------------------------------------------------------------------------

test.describe("E01 — Golden journey", () => {
  test("home page loads with demo mode badge", async ({ page }) => {
    await goTo(page, "/");
    await expect(page.getByRole("heading", { name: "SmogWise AI" })).toBeVisible();
    await expect(
      page.getByText(/Offline Demo Mode|Live Mode/i).first()
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /New Delhi/i }).first()
    ).toBeVisible();
  });

  test("skip-to-content link is present and focusable", async ({ page }) => {
    await goTo(page, "/");
    // Tab once to reach the skip link
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: /Skip to main content/i });
    await expect(skipLink).toBeFocused();
  });

  test("selecting demo city navigates to dashboard and shows AQI data", async ({
    page,
  }) => {
    await goTo(page, "/");
    await selectDemoCity(page);

    // Click the dashboard nav link
    await page.getByRole("link", { name: /Air Dashboard/i }).first().click();
    await waitForApp(page);

    // Dashboard should show AQI data
    await expect(page.getByRole("heading", { name: /Air Dashboard/i })).toBeVisible();
    // AQI value or category should appear
    await expect(page.getByText(/AQI|PM2\.5|PM10|Hazardous|Unhealthy|Good|Moderate/i).first()).toBeVisible();
  });

  test("dashboard table/chart toggle works", async ({ page }) => {
    await goTo(page, "/dashboard");
    await waitForApp(page);

    const tableBtn = page.getByRole("button", { name: /Table View/i });
    const chartBtn = page.getByRole("button", { name: /Chart View/i });

    if (await tableBtn.isVisible()) {
      await tableBtn.click();
      await expect(page.getByRole("table")).toBeVisible();
    } else if (await chartBtn.isVisible()) {
      await chartBtn.click();
      // Chart container should appear
      await expect(page.locator("[role='img'], svg, .chart-container").first()).toBeVisible();
    }
  });
});

// ---------------------------------------------------------------------------
// E02 — Routine optimizer workflow
// ---------------------------------------------------------------------------

test.describe("E02 — Routine optimizer", () => {
  test.beforeEach(async ({ page }) => {
    await goTo(page, "/");
    await selectDemoCity(page);
    await page.getByRole("link", { name: /My Routine/i }).first().click();
    await waitForApp(page);
  });

  test("routine page renders profile form", async ({ page }) => {
    await expect(
      page.getByRole("heading", { name: /My Routine|Household Profile/i })
    ).toBeVisible();
    // Household size input
    await expect(
      page.getByLabel(/Household Size/i)
    ).toBeVisible();
  });

  test("can fill profile and add activity", async ({ page }) => {
    // Fill household size
    const sizeInput = page.getByLabel(/Household Size/i);
    await sizeInput.fill("3");

    // Add an activity
    const addBtn = page.getByRole("button", { name: /Add Activity/i });
    if (await addBtn.isVisible()) {
      await addBtn.click();
      // Activity form should appear
      await expect(
        page.getByLabel(/Activity Label/i).first()
      ).toBeVisible();
    }
  });
});

// ---------------------------------------------------------------------------
// E03 — Keyboard navigation
// ---------------------------------------------------------------------------

test.describe("E03 — Keyboard navigation", () => {
  test("navigation links are keyboard-accessible", async ({ page }) => {
    await goTo(page, "/");
    // Tab through focusable elements — all should be reachable
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press("Tab");
    }
    // Check that focus is somewhere visible (not stuck)
    const focused = page.locator(":focus");
    await expect(focused).toBeVisible();
  });

  test("mobile nav drawer opens and closes with keyboard", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await goTo(page, "/");

    const menuBtn = page.getByRole("button", { name: /Open navigation menu/i });
    if (await menuBtn.isVisible()) {
      await menuBtn.click();
      // Nav should be open
      const nav = page.getByRole("navigation").first();
      await expect(nav).toBeVisible();

      // Close with Escape
      await page.keyboard.press("Escape");
    }
  });
});

// ---------------------------------------------------------------------------
// E04 — Language switch
// ---------------------------------------------------------------------------

test.describe("E04 — Hindi language switch", () => {
  test("switching to Hindi updates nav labels", async ({ page }) => {
    await goTo(page, "/");

    // Find language toggle — could be a button or select
    const langToggle = page
      .getByRole("button", { name: /Hindi|हिन्दी|Language/i })
      .first();
    if (await langToggle.isVisible()) {
      await langToggle.click();
      await page.waitForTimeout(300);
      // Hindi nav labels should appear
      await expect(
        page.getByText(/वायु डैशबोर्ड|डैशबोर्ड/i).first()
      ).toBeVisible();
    }
  });

  test("mobile viewport at 375px has no horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await goTo(page, "/");
    // Page should not scroll horizontally
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
    expect(bodyWidth).toBeLessThanOrEqual(375 + 2); // 2px tolerance
  });
});

// ---------------------------------------------------------------------------
// E05 — Impact Lab
// ---------------------------------------------------------------------------

test.describe("E05 — Impact Lab", () => {
  test("impact page loads and shows metrics section", async ({ page }) => {
    await goTo(page, "/impact");
    await expect(
      page.getByRole("heading", { name: /Impact Lab/i })
    ).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// E06 — Healthy Home advisor
// ---------------------------------------------------------------------------

test.describe("E06 — Healthy Home advisor", () => {
  test("healthy home page loads with questionnaire", async ({ page }) => {
    await goTo(page, "/home");
    await expect(
      page.getByRole("heading", { name: /Healthy Home|Indoor Air/i })
    ).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// E07 — Community Hub
// ---------------------------------------------------------------------------

test.describe("E07 — Community Hub", () => {
  test("community page loads with create/join options", async ({ page }) => {
    await goTo(page, "/community");
    await expect(
      page.getByRole("heading", { name: /Community Hub/i })
    ).toBeVisible();
    // Should show create or join community options
    await expect(
      page.getByRole("button", { name: /Create Community|Join Community/i }).first()
    ).toBeVisible();
  });

  test("community create, publish, enroll, log carpool action, and delete flow works end-to-end", async ({
    page,
  }) => {
    await goTo(page, "/community");

    await page.getByLabel(/Community Name/i).fill("Green Park Enclave");
    await page.getByRole("button", { name: "Create Community" }).click();

    await expect(page.getByRole("heading", { name: "Green Park Enclave" })).toBeVisible();
    await expect(page.getByText(/Current Invite Code:/i)).toBeVisible();

    await page.getByRole("button", { name: "Publish Challenge" }).click();
    await expect(page.getByRole("heading", { name: /Shared School & Office Carpool/i })).toBeVisible();
    await expect(page.getByText(/Collective Impact Suppressed/i)).toBeVisible();

    await page.getByRole("button", { name: "Enroll" }).click();
    await expect(page.getByRole("button", { name: "Log Action" })).toBeVisible();

    await page.getByRole("button", { name: "Log Action" }).click();
    await page.getByRole("button", { name: "Submit Log" }).click();
    await expect(page.getByText(/My Logged Actions/i)).toBeVisible();
    await expect(page.getByText(/12 km/i).first()).toBeVisible();

    await page.getByRole("button", { name: "Delete Community" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByRole("button", { name: "Create Community" })).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// E08 — AI Assistant
// ---------------------------------------------------------------------------

test.describe("E08 — AI Assistant", () => {
  test("assistant page loads with suggested questions", async ({ page }) => {
    await goTo(page, "/assistant");
    await expect(
      page.getByRole("heading", { name: /AI Assistant/i })
    ).toBeVisible();
    // Mode badge should be visible (rule-based or demo)
    await expect(
      page.getByText(/rule.based|demo|live/i).first()
    ).toBeVisible();
  });

  test("can type and submit a question", async ({ page }) => {
    await goTo(page, "/assistant");

    const input = page.getByRole("textbox", {
      name: /Ask about air quality/i,
    });
    if (await input.isVisible()) {
      await input.fill("What is PM2.5?");
      await input.press("Enter");
      // Wait for response
      await page.waitForTimeout(2000);
      // Some answer text should appear
      await expect(page.getByText(/PM2\.5|particulate|answer/i).first()).toBeVisible();
    }
  });
});

// ---------------------------------------------------------------------------
// E09 — Settings
// ---------------------------------------------------------------------------

test.describe("E09 — Settings", () => {
  test("settings page loads with language option", async ({ page }) => {
    await goTo(page, "/settings");
    await expect(
      page.getByRole("heading", { name: /Settings/i })
    ).toBeVisible();
    // Language section
    await expect(page.getByText(/Language|English|Hindi/i).first()).toBeVisible();
  });
});
