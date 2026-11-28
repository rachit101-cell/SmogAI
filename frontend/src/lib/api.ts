import type {
  ActionLogItem,
  ActivityInput,
  ApiErrorDetail,
  ApiErrorEnvelope,
  AssistantResponse,
  ChallengeItem,
  ChallengeTemplate,
  ChatTurn,
  CityMatch,
  CommunitySummary,
  EnvironmentResponse,
  HomeAdviceResponse,
  ImpactOverride,
  ImpactResponse,
  PlanResponse,
  ProfilePayload,
  ProfileResponse,
} from "./types";

export class ApiError extends Error {
  status: number;
  code: string;
  detail: ApiErrorDetail;
  retryAfterSeconds?: number;

  constructor(status: number, detail: ApiErrorDetail, retryAfterSeconds?: number) {
    super(detail.message);
    this.name = "ApiError";
    this.status = status;
    this.code = detail.code;
    this.detail = detail;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

let csrfTokenStore = "";

export function setCsrfToken(token: string): void {
  csrfTokenStore = token;
}

export function getCsrfToken(): string {
  return csrfTokenStore;
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const method = (init.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD" && csrfTokenStore) {
    headers.set("X-CSRF-Token", csrfTokenStore);
  }

  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers,
    credentials: "same-origin",
  });

  const retryAfterHeader = res.headers.get("Retry-After");
  const retryAfter = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : undefined;

  if (!res.ok) {
    let parsed: ApiErrorEnvelope | null = null;
    try {
      parsed = (await res.json()) as ApiErrorEnvelope;
    } catch {
      parsed = null;
    }
    const detail: ApiErrorDetail = parsed?.error || {
      code: `HTTP_${res.status}`,
      message: "Request could not be completed.",
      request_id: "client",
    };
    throw new ApiError(res.status, detail, Number.isFinite(retryAfter) ? retryAfter : undefined);
  }

  return (await res.json()) as T;
}

export const api = {
  getHealth: () =>
    requestJson<{ status: string; version: string; mode: "demo" | "live" }>("/health"),

  getSession: async () => {
    const res = await requestJson<{
      session_id: string;
      csrf_token: string;
      expires_at: string;
      mode: "demo" | "live";
    }>("/session", { method: "GET" });
    setCsrfToken(res.csrf_token);
    return res;
  },

  createSession: async () => {
    const res = await requestJson<{
      session_id: string;
      csrf_token: string;
      expires_at: string;
      mode: "demo" | "live";
    }>("/session", { method: "POST" });
    setCsrfToken(res.csrf_token);
    return res;
  },

  deleteSession: (confirm: boolean) =>
    requestJson<{ deleted: boolean }>("/session", {
      method: "DELETE",
      body: JSON.stringify({ confirm }),
    }),

  searchCities: (q: string) =>
    requestJson<{ cities: CityMatch[]; mode: string }>(
      `/cities?q=${encodeURIComponent(q.trim())}`
    ),

  getEnvironment: (cityId: string) =>
    requestJson<EnvironmentResponse>(
      `/environment?city_id=${encodeURIComponent(cityId)}`
    ),

  getProfile: () => requestJson<ProfileResponse>("/profile"),

  saveProfile: (payload: ProfilePayload) =>
    requestJson<ProfileResponse>("/profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  createPlan: (payload: {
    profile_revision: number;
    snapshot_id: string;
    city_id: string;
    activities: ActivityInput[];
  }) =>
    requestJson<PlanResponse>("/plans", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  computeImpact: (payload: {
    plan_id: string;
    accepted_action_ids: string[];
    overrides: ImpactOverride[];
  }) =>
    requestJson<ImpactResponse>("/impact", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getHomeAdvice: (payload: { profile_revision: number; snapshot_id: string }) =>
    requestJson<HomeAdviceResponse>("/home/advice", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  askAssistant: (payload: { question: string; plan_id?: string | null; history: ChatTurn[] }) =>
    requestJson<AssistantResponse>("/assistant", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getChallengeTemplates: () =>
    requestJson<{ templates: ChallengeTemplate[] }>("/communities/templates"),

  getMyCommunity: () => requestJson<{ community: CommunitySummary | null }>("/communities/me"),

  createCommunity: (payload: { name: string; city_id: string; city_timezone: string }) =>
    requestJson<{ community: CommunitySummary; invite_code: string; expires_at: string }>(
      "/communities",
      { method: "POST", body: JSON.stringify(payload) }
    ),

  joinCommunity: (inviteCode: string) =>
    requestJson<{ community: CommunitySummary }>("/communities/join", {
      method: "POST",
      body: JSON.stringify({ invite_code: inviteCode }),
    }),

  rotateInvite: (communityId: string) =>
    requestJson<{ invite_code: string; expires_at: string }>(
      `/communities/${encodeURIComponent(communityId)}/invite`,
      { method: "POST" }
    ),

  createChallenge: (
    communityId: string,
    payload: {
      template_id: string;
      start_date: string;
      end_date: string;
      title?: string;
      description?: string;
    }
  ) =>
    requestJson<{ challenge: ChallengeItem }>(
      `/communities/${encodeURIComponent(communityId)}/challenges`,
      { method: "POST", body: JSON.stringify(payload) }
    ),

  listChallenges: (communityId: string) =>
    requestJson<{ challenges: ChallengeItem[] }>(
      `/communities/${encodeURIComponent(communityId)}/challenges`
    ),

  enrollChallenge: (challengeId: string) =>
    requestJson<{ enrolled: boolean }>(
      `/challenges/${encodeURIComponent(challengeId)}/enroll`,
      { method: "POST" }
    ),

  logChallengeAction: (
    challengeId: string,
    payload: { date: string; idempotency_key: string; fields: Record<string, unknown> }
  ) =>
    requestJson<{ log: ActionLogItem }>(
      `/challenges/${encodeURIComponent(challengeId)}/logs`,
      { method: "POST", body: JSON.stringify(payload) }
    ),

  listMyLogs: (challengeId: string) =>
    requestJson<{ logs: ActionLogItem[] }>(
      `/challenges/${encodeURIComponent(challengeId)}/logs/me`
    ),

  deleteMyLog: (logId: string) =>
    requestJson<{ deleted: boolean }>(`/logs/${encodeURIComponent(logId)}`, {
      method: "DELETE",
    }),

  leaveCommunity: (communityId: string) =>
    requestJson<{ left: boolean }>(
      `/communities/${encodeURIComponent(communityId)}/membership`,
      { method: "DELETE", body: JSON.stringify({ confirm: true }) }
    ),

  deleteCommunity: (communityId: string) =>
    requestJson<{ deleted: boolean }>(`/communities/${encodeURIComponent(communityId)}`, {
      method: "DELETE",
      body: JSON.stringify({ confirm: true }),
    }),
};
