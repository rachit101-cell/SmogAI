export type Language = "en" | "hi";

export interface ApiErrorDetail {
  code: string;
  message: string;
  field_errors?: Record<string, string>;
  request_id: string;
}

export interface ApiErrorEnvelope {
  error: ApiErrorDetail;
}

export interface Coordinates {
  lat: number;
  lon: number;
}

export interface CityMatch {
  city_id: string;
  name: string;
  region: string;
  country: string;
  timezone: string;
  coordinates: Coordinates;
}

export interface AqiInfo {
  value: number | null;
  standard: string;
  category: string | null;
}

export interface PollutantsInfo {
  pm25: number | null;
  pm10: number | null;
  unit: string;
}

export interface HourlySlot {
  time: string;
  pm25: number | null;
  pm10: number | null;
  aqi: number | null;
}

export interface CleanerWindow {
  start_time: string;
  end_time: string;
  avg_pm25: number;
  note: string;
}

export interface PriorityAction {
  id: string;
  title: string;
  reason: string;
}

export interface EnvironmentResponse {
  snapshot_id: string;
  city_id: string;
  city_name: string;
  timezone: string;
  source: string;
  model_vs_measurement: string;
  standard: string;
  valid_at: string;
  fetched_at: string;
  age_seconds: number;
  status: "live" | "stale" | "demo" | "unavailable";
  aqi: AqiInfo;
  pollutants: PollutantsInfo;
  hourly: HourlySlot[];
  cleaner_windows: CleanerWindow[];
  priority_actions: PriorityAction[];
}

export type SensitivityFlag = "child" | "older_adult" | "respiratory_sensitivity";
export type BudgetBand = "no_cost" | "low_cost" | "moderate";
export type CookingType = "gas" | "lpg" | "induction_electric" | "biomass_solid";
export type TransportOption =
  | "carpool"
  | "public_transit"
  | "ev_cab"
  | "remote_work"
  | "walk_cycle";

export interface ProfilePayload {
  city_id: string;
  household_size: number;
  sensitivity_flags: SensitivityFlag[];
  budget_band: BudgetBand;
  cooking_type: CookingType;
  exhaust: boolean;
  purifier: boolean;
  transport_options: TransportOption[];
  language: Language;
}

export interface ProfileResponse {
  profile: ProfilePayload | null;
  revision: number;
}

export type SettingType = "indoor" | "outdoor" | "transit";
export type ModeType =
  | "car"
  | "two_wheeler"
  | "bus"
  | "metro"
  | "ev_car"
  | "walk"
  | "cycle"
  | "none";

export interface ActivityInput {
  id: string;
  label: string;
  start_minute: number;
  duration_min: number;
  setting: SettingType;
  flexible: boolean;
  earliest_minute?: number | null;
  latest_minute?: number | null;
  mode: ModeType;
  distance_km: number;
  occupancy: number;
}

export interface RecommendationItem {
  action_id: string;
  catalog_action_id: string;
  activity_id: string;
  proposed_activity: ActivityInput;
  reason: string;
  tradeoff: string;
  caution: string;
  cost_band: string;
  source_ids: string[];
}

export interface ComparisonMetric {
  metric_id: string;
  label: string;
  unit: string;
  baseline: number | null;
  alternative: number | null;
  difference: number | null;
  percent_change: number | null;
  status: "available" | "unavailable";
  method: string;
  factor_version: string;
  assumptions: string[];
  limitations: string[];
}

export interface PlanExplanationItem {
  action_id: string;
  reason: string;
  tradeoff: string;
  metric_ids: string[];
}

export interface PlanResponse {
  plan_id: string;
  city_id: string;
  snapshot_id: string;
  data_mode: string;
  baseline: ActivityInput[];
  proposed: ActivityInput[];
  recommendations: RecommendationItem[];
  metrics: ComparisonMetric[];
  explanations: {
    summary: string;
    explanations: PlanExplanationItem[];
    unsupported: boolean;
    mode: string;
  };
  mode: string;
}

export interface ImpactOverride {
  activity_id: string;
  mode?: ModeType;
  distance_km?: number;
  occupancy?: number;
}

export interface ImpactResponse {
  plan_id: string;
  baseline: ActivityInput[];
  alternative: ActivityInput[];
  metrics: ComparisonMetric[];
  mode: string;
}

export interface HomeActionCard {
  action_id: string;
  title: string;
  when: string;
  how: string;
  reason: string;
  cost_band: string;
  caution: string;
  source_ids: string[];
}

export interface HomeAdviceResponse {
  city_id: string;
  snapshot_id: string;
  action_cards: HomeActionCard[];
  mode: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export interface AssistantResponse {
  answer: string;
  action_ids: string[];
  metric_ids: string[];
  unsupported: boolean;
  mode: string;
}

export interface ChallengeTemplate {
  template_id: string;
  template_version: string;
  title: string;
  description: string;
  objective: string;
  instructions: string;
  safety_notes: string;
  metric_definition: string;
  unit: string;
}

export interface ChallengeAggregate {
  suppressed: boolean;
  min_contributors: number;
  suppression_reason: string | null;
  enrolled_households: number;
  reporting_households: number | null;
  completed_actions: number | null;
  total_quantity: number | null;
  unit: string;
  total_estimated_co2_kg: number | null;
}

export interface ChallengeItem {
  challenge_id: string;
  community_id: string;
  template_id: string;
  template_version: string;
  title: string;
  description: string;
  objective: string;
  instructions: string;
  safety_notes: string;
  metric_definition: string;
  start_date: string;
  end_date: string;
  status: string;
  enrolled: boolean;
  aggregate: ChallengeAggregate;
}

export interface CommunitySummary {
  community_id: string;
  name: string;
  city_id: string;
  city_timezone: string;
  role: "owner" | "member";
  member_count: number;
  created_at: string;
}

export interface CreateCommunityResponse {
  community_id: string;
  name: string;
  city_id: string;
  role: "owner";
  invite_code: string;
  invite_expires_at: string;
}

export interface JoinCommunityResponse {
  community_id: string;
  name: string;
  city_id: string;
  role: "member";
}

export interface ActionLogItem {
  log_id: string;
  challenge_id: string;
  date: string;
  quantity: number;
  unit: string;
  estimated_co2_kg: number | null;
  factor_version: string;
  created_at: string;
}
