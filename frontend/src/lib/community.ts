import type { ActionLogItem } from "./types";

export interface CommunityLogFormValues {
  roundTripKm: number;
  occupancy: number;
  soloCarsDisplaced: number;
  tripRef: string;
  avoidedKm: number;
  vehicleType: string;
  idlingMinutes: number;
  safelyParked: boolean;
  noSafetyCriticalNeed: boolean;
}

/** Build backend-compatible field payload for the selected challenge template. */
export function buildActionFields(
  templateId: string,
  values: CommunityLogFormValues
): Record<string, unknown> {
  if (templateId === "carpool") {
    return {
      distance_km: values.roundTripKm,
      occupancy: values.occupancy,
      solo_cars_displaced: values.soloCarsDisplaced,
      trip_reference: values.tripRef.trim(),
    };
  }
  if (templateId === "avoid_trips") {
    const trimmedRef = values.tripRef.trim();
    return {
      distance_km: values.avoidedKm,
      baseline_vehicle_type: values.vehicleType,
      not_replaced_by_motorized: true,
      ...(trimmedRef ? { trip_reference: trimmedRef } : {}),
    };
  }
  if (templateId === "reduce_idling") {
    return {
      minutes: values.idlingMinutes,
      safely_parked: values.safelyParked,
      no_safety_critical_need: values.noSafetyCriticalNeed,
    };
  }
  return { confirmed: true };
}

export type ChallengeLogsMap = Record<string, ActionLogItem[]>;
