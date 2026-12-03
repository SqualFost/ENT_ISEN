"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import {
  CACHE_TTL,
  IsenApiError,
  clearAllCache,
  getCacheKey,
  isenApi,
  resetRevalidationTracker,
  setCached,
} from "@/lib/isen-api";
import { clearSavedCursus } from "@/lib/cursus-storage";

const TOKEN_STORAGE_KEY = "isen_token";
const DEMO_STORAGE_KEY = "isen_demo";
const LAST_USER_STORAGE_KEY = "isen_last_user";

export interface AuthContextValue {
  token: string | null;
  isDemo: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  loginDemo: () => void;
  logout: () => void;
  refreshAll: () => Promise<void>;
  lastUpdated: Record<string, number>;
  handleAuthError: (err: unknown) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function getCurrentWeekBounds(): { startMs: number; endMs: number } {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = monday.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  monday.setDate(monday.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  return { startMs: monday.getTime(), endMs: sunday.getTime() };
}

const emptySubscribe = () => () => {};

function readStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function readStoredDemo(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      !window.localStorage.getItem(TOKEN_STORAGE_KEY) &&
      window.localStorage.getItem(DEMO_STORAGE_KEY) === "1"
    );
  } catch {
    return false;
  }
}

function readStoredLastUser(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LAST_USER_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [tokenState, setToken] = useState<string | null>(() => readStoredToken());
  const [isDemoState, setIsDemo] = useState<boolean>(() => readStoredDemo());
  const [lastUpdated, setLastUpdated] = useState<Record<string, number>>({});
  const sessionGenRef = useRef(0);

  const token = isHydrated ? tokenState : null;
  const isDemo = isHydrated ? isDemoState : false;
  const isLoading = !isHydrated;

  const clearSessionStorageKeys = useCallback(() => {
    clearSavedCursus();
    clearAllCache();
  }, []);

  const expireSession = useCallback(() => {
    sessionGenRef.current += 1;
    setToken(null);
    setIsDemo(false);
    setLastUpdated({});
    try {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const logout = useCallback(() => {
    expireSession();
    try {
      window.localStorage.removeItem(LAST_USER_STORAGE_KEY);
    } catch {
      // Ignore localStorage errors
    }
    clearSessionStorageKeys();
  }, [expireSession, clearSessionStorageKeys]);

  const handleAuthError = useCallback(
    (err: unknown): boolean => {
      if (
        err instanceof IsenApiError &&
        (err.code === "SESSION_EXPIRED" ||
          err.code === "UNAUTHORIZED" ||
          err.status === 401)
      ) {
        expireSession();
        router.replace("/login?reason=expired");
        return true;
      }
      return false;
    },
    [expireSession, router]
  );

  const login = useCallback(
    async (username: string, password: string) => {
      const gen = sessionGenRef.current;
      const normalizedUser = username.trim().toLowerCase();
      const previousUser = readStoredLastUser();
      const newToken = await isenApi.login(username, password);
      if (sessionGenRef.current !== gen) {
        return;
      }
      sessionGenRef.current += 1;
      const isSameUser = Boolean(previousUser && previousUser === normalizedUser);
      if (isSameUser) {
        resetRevalidationTracker();
      } else {
        clearSessionStorageKeys();
      }
      try {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
        window.localStorage.setItem(LAST_USER_STORAGE_KEY, normalizedUser);
        window.localStorage.removeItem(DEMO_STORAGE_KEY);
      } catch {
        // Ignore localStorage errors
      }
      setToken(newToken);
      setIsDemo(false);
      setLastUpdated({});
    },
    [clearSessionStorageKeys]
  );

  const loginDemo = useCallback(() => {
    sessionGenRef.current += 1;
    clearSessionStorageKeys();
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, "1");
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(LAST_USER_STORAGE_KEY);
    } catch {
      // Ignore localStorage errors
    }
    const now = Date.now();
    setToken(null);
    setIsDemo(true);
    setLastUpdated({
      agenda: now,
      notations: now,
      classNotations: now,
      absences: now,
      personalInfo: now,
    });
  }, [clearSessionStorageKeys]);

  const refreshAll = useCallback(async () => {
    if (isDemo && !token) {
      const now = Date.now();
      setLastUpdated({
        agenda: now,
        notations: now,
        classNotations: now,
        absences: now,
        personalInfo: now,
      });
      return;
    }

    if (!token) return;

    const gen = sessionGenRef.current;
    const activeToken = token;
    const { startMs, endMs } = getCurrentWeekBounds();

    const fetchAndCacheIfCurrent = async <T,>(
      cacheKey: string,
      ttlMs: number,
      fetcher: () => Promise<T>
    ): Promise<number | null> => {
      const data = await fetcher();
      if (sessionGenRef.current !== gen) {
        return null;
      }
      const entry = setCached(cacheKey, data, ttlMs);
      return entry.updatedAt;
    };

    const keys = [
      "agenda",
      "notations",
      "classNotations",
      "absences",
      "personalInfo",
    ] as const;

    const results = await Promise.allSettled([
      fetchAndCacheIfCurrent(
        getCacheKey(`agenda_${startMs}_${endMs}`),
        CACHE_TTL.AGENDA,
        () => isenApi.getAgenda(activeToken, startMs, endMs, true)
      ),
      fetchAndCacheIfCurrent(
        getCacheKey("notations"),
        CACHE_TTL.NOTATIONS,
        () => isenApi.getNotations(activeToken, true)
      ),
      fetchAndCacheIfCurrent(
        getCacheKey("class_notations"),
        CACHE_TTL.CLASS_NOTATIONS,
        () => isenApi.getClassNotations(activeToken, true)
      ),
      fetchAndCacheIfCurrent(
        getCacheKey("absences"),
        CACHE_TTL.ABSENCES,
        () => isenApi.getAbsences(activeToken, true)
      ),
      fetchAndCacheIfCurrent(
        getCacheKey("personal_info"),
        CACHE_TTL.PERSONAL_INFO,
        () => isenApi.getPersonalInformations(activeToken, true)
      ),
    ]);

    if (sessionGenRef.current !== gen) {
      return;
    }

    const updatedEntries: Record<string, number> = {};
    const errors: unknown[] = [];

    results.forEach((res, idx) => {
      if (res.status === "fulfilled") {
        if (res.value !== null) {
          updatedEntries[keys[idx]] = res.value;
        }
      } else {
        errors.push(res.reason);
      }
    });

    if (Object.keys(updatedEntries).length > 0) {
      setLastUpdated((prev) => ({ ...prev, ...updatedEntries }));
    }

    if (errors.length > 0) {
      const hasUnauthorized = errors.some(
        (err) =>
          err instanceof IsenApiError &&
          (err.code === "UNAUTHORIZED" || err.status === 401)
      );
      if (hasUnauthorized || Object.keys(updatedEntries).length === 0) {
        for (const err of errors) {
          if (handleAuthError(err)) {
            return;
          }
        }
      }
      throw errors[0];
    }
  }, [isDemo, token, handleAuthError]);

  const isAuthenticated = Boolean(token) || isDemo;

  return (
    <AuthContext.Provider
      value={{
        token,
        isDemo,
        isAuthenticated,
        isLoading,
        login,
        loginDemo,
        logout,
        refreshAll,
        lastUpdated,
        handleAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
