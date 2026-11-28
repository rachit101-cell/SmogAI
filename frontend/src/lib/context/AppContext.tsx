"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ApiError, api, setCsrfToken } from "../api";
import { getDictionary, type Dictionary, type Language } from "../i18n/dictionaries";
import type {
  CityMatch,
  EnvironmentResponse,
  PlanResponse,
  ProfilePayload,
} from "../types";

export const DEMO_NEW_DELHI: CityMatch = {
  city_id: "demo:new-delhi",
  name: "New Delhi",
  region: "Delhi",
  country: "India",
  timezone: "Asia/Kolkata",
  coordinates: { lat: 28.6139, lon: 77.209 },
};

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: Dictionary;
  appMode: "demo" | "live";
  sessionReady: boolean;
  sessionExpired: boolean;
  ensureSession: () => Promise<boolean>;
  recoverSession: () => Promise<void>;
  deleteAllData: () => Promise<void>;
  city: CityMatch | null;
  selectCity: (nextCity: CityMatch) => void;
  snapshot: EnvironmentResponse | null;
  envLoading: boolean;
  envError: string | null;
  refreshEnvironment: (targetCity?: CityMatch) => Promise<void>;
  profile: ProfilePayload | null;
  profileRevision: number;
  setProfileState: (profile: ProfilePayload | null, revision: number) => void;
  plan: PlanResponse | null;
  setPlan: (nextPlan: PlanResponse | null) => void;
  acceptedActionIds: string[];
  setAcceptedActionIds: React.Dispatch<React.SetStateAction<string[]>>;
  handleApiError: (err: unknown) => string;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_CITY_KEY = "smogwise_city_v1";
const STORAGE_LANG_KEY = "smogwise_lang_v1";
const STORAGE_SESSION_HINT_KEY = "smogwise_session_active_v1";

function resolveInitialCity(): CityMatch {
  if (typeof window === "undefined") {
    return DEMO_NEW_DELHI;
  }
  const savedCity = window.sessionStorage.getItem(STORAGE_CITY_KEY);
  if (!savedCity) {
    return DEMO_NEW_DELHI;
  }
  try {
    const parsed = JSON.parse(savedCity) as CityMatch;
    if (parsed.city_id === DEMO_NEW_DELHI.city_id) {
      return parsed;
    }
  } catch {
    // Ignore malformed stored city JSON and fall back to default New Delhi fixture
  }
  return DEMO_NEW_DELHI;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>("en");
  const [appMode, setAppMode] = useState<"demo" | "live">("demo");
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  const [city, setCity] = useState<CityMatch | null>(DEMO_NEW_DELHI);
  const [snapshot, setSnapshot] = useState<EnvironmentResponse | null>(null);
  const [envLoading, setEnvLoading] = useState(false);
  const [envError, setEnvError] = useState<string | null>(null);

  const [profile, setProfile] = useState<ProfilePayload | null>(null);
  const [profileRevision, setProfileRevision] = useState(0);
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [acceptedActionIds, setAcceptedActionIds] = useState<string[]>([]);

  const cityRef = useRef<CityMatch | null>(city);
  const t = useMemo(() => getDictionary(language), [language]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_LANG_KEY, lang);
      document.documentElement.lang = lang;
    }
  }, []);

  const handleApiError = useCallback(
    (err: unknown): string => {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setSessionExpired(true);
          return t.common.sessionExpired;
        }
        if (err.status === 429) {
          const wait = err.retryAfterSeconds ? ` (${err.retryAfterSeconds}s)` : "";
          return `${t.common.rateLimited}${wait}`;
        }
        return err.detail.message || t.common.errorGeneric;
      }
      return t.common.errorGeneric;
    },
    [t]
  );

  const handleApiErrorRef = useRef(handleApiError);
  useEffect(() => {
    handleApiErrorRef.current = handleApiError;
  }, [handleApiError]);

  const ensureSession = useCallback(async (): Promise<boolean> => {
    const hasHint =
      typeof window !== "undefined" &&
      window.localStorage.getItem(STORAGE_SESSION_HINT_KEY) === "1";
    if (hasHint) {
      try {
        const existing = await api.getSession();
        setAppMode(existing.mode);
        setSessionReady(true);
        setSessionExpired(false);
        return true;
      } catch {
        // Cookie missing or expired; fall through to create a fresh anonymous session
      }
    }
    try {
      const sess = await api.createSession();
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_SESSION_HINT_KEY, "1");
      }
      setAppMode(sess.mode);
      setSessionReady(true);
      setSessionExpired(false);
      return true;
    } catch {
      setSessionExpired(true);
      return false;
    }
  }, []);

  const recoverSession = useCallback(async () => {
    setCsrfToken("");
    const ok = await ensureSession();
    if (ok) {
      setProfile(null);
      setProfileRevision(0);
      setPlan(null);
      setAcceptedActionIds([]);
    }
  }, [ensureSession]);

  const deleteAllData = useCallback(async () => {
    await api.deleteSession(true);
    setCsrfToken("");
    setProfile(null);
    setProfileRevision(0);
    setPlan(null);
    setAcceptedActionIds([]);
    await ensureSession();
  }, [ensureSession]);

  const loadEnvironmentForCity = useCallback(async (activeCity: CityMatch) => {
    setEnvLoading(true);
    setEnvError(null);
    try {
      const data = await api.getEnvironment(activeCity.city_id);
      setSnapshot(data);
    } catch (err) {
      setEnvError(handleApiErrorRef.current(err));
    } finally {
      setEnvLoading(false);
    }
  }, []);

  const refreshEnvironment = useCallback(
    async (targetCity?: CityMatch) => {
      const activeCity = targetCity || cityRef.current;
      if (!activeCity) return;
      await loadEnvironmentForCity(activeCity);
    },
    [loadEnvironmentForCity]
  );

  const selectCity = useCallback(
    (nextCity: CityMatch) => {
      const prevCityId = cityRef.current?.city_id;
      cityRef.current = nextCity;
      setCity(nextCity);
      if (prevCityId !== nextCity.city_id) {
        // Changing city invalidates any previous routine plan
        setPlan(null);
        setAcceptedActionIds([]);
      }
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(STORAGE_CITY_KEY, JSON.stringify(nextCity));
      }
      void loadEnvironmentForCity(nextCity);
    },
    [loadEnvironmentForCity]
  );

  const setProfileState = useCallback(
    (nextProfile: ProfilePayload | null, revision: number) => {
      setProfile(nextProfile);
      setProfileRevision(revision);
    },
    []
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;

    const savedLang = window.localStorage.getItem(STORAGE_LANG_KEY);
    if (savedLang === "en" || savedLang === "hi") {
      setLanguageState(savedLang);
      document.documentElement.lang = savedLang;
    }

    const initialCity = resolveInitialCity();
    cityRef.current = initialCity;
    setCity(initialCity);
    void loadEnvironmentForCity(initialCity);

    void (async () => {
      try {
        const health = await api.getHealth();
        if (!cancelled) {
          setAppMode(health.mode);
        }
      } catch {
        // Ignore transient health failure
      }
      await ensureSession();
      try {
        const prof = await api.getProfile();
        if (!cancelled && prof.profile) {
          setProfile(prof.profile);
          setProfileRevision(prof.revision);
        }
      } catch {
        // Profile may not exist yet
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ensureSession, loadEnvironmentForCity]);

  const value = useMemo<AppContextValue>(
    () => ({
      language,
      setLanguage,
      t,
      appMode,
      sessionReady,
      sessionExpired,
      ensureSession,
      recoverSession,
      deleteAllData,
      city,
      selectCity,
      snapshot,
      envLoading,
      envError,
      refreshEnvironment,
      profile,
      profileRevision,
      setProfileState,
      plan,
      setPlan,
      acceptedActionIds,
      setAcceptedActionIds,
      handleApiError,
    }),
    [
      language,
      setLanguage,
      t,
      appMode,
      sessionReady,
      sessionExpired,
      ensureSession,
      recoverSession,
      deleteAllData,
      city,
      selectCity,
      snapshot,
      envLoading,
      envError,
      refreshEnvironment,
      profile,
      profileRevision,
      setProfileState,
      plan,
      acceptedActionIds,
      handleApiError,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
