import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChallengeCard } from "@/components/community/ChallengeCard";
import { ErrorBanner, MissingCityBanner, StatusBanner } from "@/components/FeedbackBanners";
import { formatForecastTime, getAqiBadgeStyle, getAqiCategoryLabel } from "@/lib/aqi";
import { buildActionFields } from "@/lib/community";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { ChallengeItem } from "@/lib/types";

describe("Community field builder and UI components", () => {
  const baseValues = {
    roundTripKm: 14.5,
    occupancy: 3,
    soloCarsDisplaced: 2,
    tripRef: "  school-run-1 ",
    avoidedKm: 8,
    vehicleType: "two_wheeler",
    idlingMinutes: 10,
    safelyParked: true,
    noSafetyCriticalNeed: true,
  };

  it("maps carpool, avoid_trips, reduce_idling, and avoid_waste_burning fields to backend schema", () => {
    expect(buildActionFields("carpool", baseValues)).toEqual({
      distance_km: 14.5,
      occupancy: 3,
      solo_cars_displaced: 2,
      trip_reference: "school-run-1",
    });

    expect(buildActionFields("avoid_trips", baseValues)).toEqual({
      distance_km: 8,
      baseline_vehicle_type: "two_wheeler",
      not_replaced_by_motorized: true,
      trip_reference: "school-run-1",
    });

    expect(buildActionFields("reduce_idling", baseValues)).toEqual({
      minutes: 10,
      safely_parked: true,
      no_safety_critical_need: true,
    });

    expect(buildActionFields("avoid_waste_burning", baseValues)).toEqual({
      confirmed: true,
    });
  });

  it("renders suppressed and unsuppressed ChallengeCard aggregates accurately", () => {
    const suppressedChallenge: ChallengeItem = {
      challenge_id: "ch-1",
      community_id: "comm-1",
      template_id: "carpool",
      template_version: "v1",
      title: "Morning Carpool",
      description: "Share rides to school.",
      objective: "Cut solo vehicle km",
      instructions: "Enter trip details",
      safety_notes: "Use seatbelts.",
      metric_definition: "km saved",
      start_date: "2026-11-01",
      end_date: "2026-11-30",
      status: "active",
      enrolled: true,
      aggregate: {
        suppressed: true,
        min_contributors: 5,
        suppression_reason: "Aggregate metrics are suppressed below 5 contributors.",
        enrolled_households: 3,
        reporting_households: null,
        completed_actions: null,
        total_quantity: null,
        unit: "km",
        total_estimated_co2_kg: null,
      },
    };

    const { rerender } = render(
      <ChallengeCard
        challenge={suppressedChallenge}
        myLogs={[
          {
            log_id: "log-1",
            challenge_id: "ch-1",
            date: "2026-11-15",
            quantity: 12,
            unit: "km",
            estimated_co2_kg: 2.16,
            factor_version: "sw-factors-2026.1-demo",
            created_at: "2026-11-15T08:00:00Z",
          },
        ]}
        busy={false}
        onSelectForLog={vi.fn()}
        onEnroll={vi.fn()}
        onDeleteLog={vi.fn()}
      />
    );

    expect(screen.getByText(/Collective Impact Suppressed/i)).toBeInTheDocument();
    expect(screen.getByText(/Enrolled households: 3/i)).toBeInTheDocument();
    expect(screen.getByText(/2026-11-15: 12 km/i)).toBeInTheDocument();

    rerender(
      <ChallengeCard
        challenge={{
          ...suppressedChallenge,
          enrolled: false,
          aggregate: {
            suppressed: false,
            min_contributors: 5,
            suppression_reason: null,
            enrolled_households: 6,
            reporting_households: 5,
            completed_actions: 7,
            total_quantity: 84,
            unit: "km",
            total_estimated_co2_kg: 15.12,
          },
        }}
        myLogs={[]}
        busy={false}
        onSelectForLog={vi.fn()}
        onEnroll={vi.fn()}
        onDeleteLog={vi.fn()}
      />
    );

    expect(screen.getByText(/Contributors:/i)).toBeInTheDocument();
    expect(screen.getByText(/15\.12 kg/i)).toBeInTheDocument();
  });

  it("renders shared FeedbackBanners and AQI formatting helpers", () => {
    const onRetry = vi.fn();
    render(
      <div>
        <ErrorBanner message="Network error" onRetry={onRetry} retryLabel="Retry now" />
        <StatusBanner message="Saved successfully" />
        <MissingCityBanner message="Select city" linkLabel="Go to Dashboard" />
      </div>
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Network error");
    fireEvent.click(screen.getByRole("button", { name: "Retry now" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("Saved successfully");

    const en = getDictionary("en");
    expect(getAqiCategoryLabel("very_unhealthy", en)).toBe("Very Unhealthy");
    expect(getAqiCategoryLabel(null, en)).toBe("Unavailable");
    expect(getAqiBadgeStyle("hazardous")).toContain("rose");
    expect(formatForecastTime("2026-11-28T14:00+05:30")).toBe("14:00");
  });
});
