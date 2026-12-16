"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  IsenApiError,
  fetchWithSWR,
  getCachedEntry,
} from "@/lib/isen-api";

export interface UseIsenResourceOptions<T> {
  cacheKey: string;
  ttlMs: number;
  fetcher: (token: string) => Promise<T>;
  demoData: T;
  initialData: T;
  errorFallback: string;
  refreshDep?: number;
  silentError?: boolean;
}

export interface UseIsenResourceResult<T> {
  data: T;
  isFetching: boolean;
  isRevalidating: boolean;
  error: string | null;
  retry: () => void;
}

/**
 * Shared SWR data hook for authenticated WebAurion endpoints.
 * Hydrates immediately from localStorage cache when available, revalidates
 * in the background, handles 401 session expiration, and falls back to `demoData`
 * in Demo mode.
 */
export function useIsenResource<T>({
  cacheKey,
  ttlMs,
  fetcher,
  demoData,
  initialData,
  errorFallback,
  refreshDep,
  silentError = false,
}: UseIsenResourceOptions<T>): UseIsenResourceResult<T> {
  const { token, isDemo, isAuthenticated, isLoading, handleAuthError } =
    useAuth();

  const [fetchedData, setFetchedData] = useState<T>(initialData);
  const [isFetching, setIsFetching] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const retry = useCallback(() => {
    setRetryTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;

    let cancelled = false;
    const load = async () => {
      const cached = getCachedEntry<T>(cacheKey);
      if (cached) {
        setFetchedData(cached.data);
        setIsFetching(false);
      } else {
        setIsFetching(true);
      }
      setIsRevalidating(false);
      setError(null);

      try {
        const res = await fetchWithSWR(
          cacheKey,
          ttlMs,
          () => fetcher(token),
          {
            onRevalidate: ({ data, changed }) => {
              if (!cancelled && changed) {
                setFetchedData(data);
              }
            },
            onRevalidateError: (err) => {
              if (!cancelled) {
                handleAuthError(err);
              }
            },
          }
        );

        if (!cancelled) {
          if (!cached) {
            setFetchedData(res.data);
          }
          if (res.isRevalidating && res.revalidationPromise) {
            setIsRevalidating(true);
            void res.revalidationPromise.finally(() => {
              if (!cancelled) {
                setIsRevalidating(false);
              }
            });
          }
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled && !cached && !silentError) {
          setError(
            err instanceof IsenApiError ? err.message : errorFallback
          );
        }
      } finally {
        if (!cancelled) {
          setIsFetching(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
    // `fetcher` is invoked inside effect with stable cacheKey/token dependencies
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isLoading,
    isAuthenticated,
    isDemo,
    token,
    cacheKey,
    ttlMs,
    refreshDep,
    retryTick,
    silentError,
    errorFallback,
    handleAuthError,
  ]);

  return {
    data: isDemo ? demoData : fetchedData,
    isFetching,
    isRevalidating,
    error,
    retry,
  };
}
