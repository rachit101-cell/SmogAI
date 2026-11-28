import { describe, expect, it } from "vitest";
import type { ComparisonMetric } from "@/lib/types";

function formatPercentChange(metric: ComparisonMetric): string {
  if (metric.baseline === null || metric.baseline === 0 || metric.percent_change === null) {
    return "N/A";
  }
  const sign = metric.percent_change > 0 ? "+" : "";
  return `${sign}${metric.percent_change.toFixed(1)}%`;
}

function formatSavingsLabel(metric: ComparisonMetric): string {
  if (metric.difference === null) {
    return "Unavailable";
  }
  if (metric.difference > 0) {
    return `Increase of ${metric.difference.toFixed(2)} ${metric.unit}`;
  }
  if (metric.difference < 0) {
    return `Reduction of ${Math.abs(metric.difference).toFixed(2)} ${metric.unit}`;
  }
  return `No change (0.00 ${metric.unit})`;
}

describe("ComparisonMetric formatting", () => {
  it("suppresses percent change when baseline is zero", () => {
    const metric: ComparisonMetric = {
      metric_id: "co2_kg",
      label: "Daily CO2 Emissions",
      unit: "kg CO2",
      baseline: 0,
      alternative: 1.5,
      difference: 1.5,
      percent_change: null,
      status: "available",
      method: "deterministic",
      factor_version: "1.0",
      assumptions: [],
      limitations: [],
    };
    expect(formatPercentChange(metric)).toBe("N/A");
    expect(formatSavingsLabel(metric)).toBe("Increase of 1.50 kg CO2");
  });

  it("formats negative savings as an increase rather than negative reduction", () => {
    const metric: ComparisonMetric = {
      metric_id: "pm25_dose",
      label: "Inhaled PM2.5 Dose",
      unit: "ug",
      baseline: 100,
      alternative: 120,
      difference: 20,
      percent_change: 20,
      status: "available",
      method: "deterministic",
      factor_version: "1.0",
      assumptions: [],
      limitations: [],
    };
    expect(formatPercentChange(metric)).toBe("+20.0%");
    expect(formatSavingsLabel(metric)).toBe("Increase of 20.00 ug");
  });

  it("formats positive savings as a reduction", () => {
    const metric: ComparisonMetric = {
      metric_id: "co2_kg",
      label: "Daily CO2 Emissions",
      unit: "kg CO2",
      baseline: 4.0,
      alternative: 2.5,
      difference: -1.5,
      percent_change: -37.5,
      status: "available",
      method: "deterministic",
      factor_version: "1.0",
      assumptions: [],
      limitations: [],
    };
    expect(formatPercentChange(metric)).toBe("-37.5%");
    expect(formatSavingsLabel(metric)).toBe("Reduction of 1.50 kg CO2");
  });
});
