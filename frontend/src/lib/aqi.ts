import type { Dictionary } from "./i18n/dictionaries";

const AQI_BADGE_STYLES: Record<string, string> = {
  good: "border-emerald-300 bg-emerald-50 text-emerald-900",
  moderate: "border-amber-300 bg-amber-50 text-amber-900",
  unhealthy_for_sensitive_groups: "border-orange-300 bg-orange-50 text-orange-900",
  unhealthy: "border-red-300 bg-red-50 text-red-900",
  very_unhealthy: "border-purple-300 bg-purple-50 text-purple-900",
  hazardous: "border-rose-400 bg-rose-100 text-rose-950",
};

const DEFAULT_BADGE_STYLE = "border-slate-300 bg-slate-100 text-slate-800";

export function getAqiCategoryLabel(category: string | null, t: Dictionary): string {
  switch (category) {
    case "good":
      return t.aqi.good;
    case "moderate":
      return t.aqi.moderate;
    case "unhealthy_for_sensitive_groups":
      return t.aqi.usg;
    case "unhealthy":
      return t.aqi.unhealthy;
    case "very_unhealthy":
      return t.aqi.veryUnhealthy;
    case "hazardous":
      return t.aqi.hazardous;
    default:
      return t.common.unavailable;
  }
}

export function getAqiBadgeStyle(category: string | null): string {
  return category ? (AQI_BADGE_STYLES[category] ?? DEFAULT_BADGE_STYLE) : DEFAULT_BADGE_STYLE;
}

/** Extract HH:MM local time portion from an ISO 8601 timestamp string. */
export function formatForecastTime(isoTime: string): string {
  return isoTime.slice(11, 16);
}
