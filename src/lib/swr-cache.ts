import { useSyncExternalStore } from "react";
import type { CacheEntry, ScheduleEvent } from "@/types/isen";

export const CACHE_PREFIX = "isen_cache_";

export const CACHE_TTL = {
  AGENDA: 15 * 60_000,
  EVENT_DETAILS: 60 * 60_000,
  NOTATIONS: 30 * 60_000,
  CLASS_NOTATIONS: 30 * 60_000,
  ABSENCES: 30 * 60_000,
  PERSONAL_INFO: 24 * 60 * 60_000,
  PERSONAL_PHOTO: 24 * 60 * 60_000,
} as const;

export const REVALIDATE_MIN_AGE_MS = 60_000;
const revalidatedThisSession = new Set<string>();

let cacheVersion = 0;
const cacheListeners = new Set<() => void>();

let activeSwrCount = 0;
const swrActivityListeners = new Set<() => void>();

function emitCacheChange(): void {
  cacheVersion += 1;
  for (const listener of cacheListeners) {
    listener();
  }
}

function emitSwrActivity(): void {
  for (const listener of swrActivityListeners) {
    listener();
  }
}

function beginSwrActivity(): void {
  activeSwrCount += 1;
  emitSwrActivity();
}

function endSwrActivity(): void {
  activeSwrCount = Math.max(0, activeSwrCount - 1);
  emitSwrActivity();
}

export function subscribeCacheUpdates(listener: () => void): () => void {
  cacheListeners.add(listener);
  return () => {
    cacheListeners.delete(listener);
  };
}

export function getCacheVersion(): number {
  return cacheVersion;
}

export function subscribeSwrActivity(listener: () => void): () => void {
  swrActivityListeners.add(listener);
  return () => {
    swrActivityListeners.delete(listener);
  };
}

export function getActiveSwrCount(): number {
  return activeSwrCount;
}

/**
 * Subscribes a React component (such as AppShell) to in-flight SWR fetches and
 * background revalidations so sync indicators spin automatically.
 */
export function useActiveSwrCount(): number {
  return useSyncExternalStore(
    subscribeSwrActivity,
    getActiveSwrCount,
    () => 0
  );
}

/**
 * Subscribes a React component (such as AppShell or AnnalesPage) to SWR cache
 * writes/clears so derived identity & cursus labels update immediately on first fetch.
 */
export function useCacheVersion(): number {
  return useSyncExternalStore(
    subscribeCacheUpdates,
    getCacheVersion,
    () => 0
  );
}

/**
 * Returns the most recent `updatedAt` timestamp across all cached SWR entries,
 * or 0 if no cache entry is present.
 */
export function getLatestCacheTimestamp(): number {
  const storage = getStorage();
  if (!storage) return 0;

  let latest = 0;
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(CACHE_PREFIX)) continue;
      const entry = getCachedEntry<unknown>(key);
      if (entry && entry.updatedAt > latest) {
        latest = entry.updatedAt;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return latest;
}

export function resetRevalidationTracker(): void {
  revalidatedThisSession.clear();
}

export interface StaleCacheEntry<T> extends CacheEntry<T> {
  isStale: boolean;
}

export interface SwrOptions<T> {
  forceRefresh?: boolean;
  revalidateMinAgeMs?: number;
  onRevalidate?: (result: { data: T; updatedAt: number; changed: boolean }) => void;
  onRevalidateError?: (err: unknown) => void;
}

export interface SwrResult<T> {
  data: T;
  updatedAt: number;
  fromCache: boolean;
  isStale: boolean;
  isRevalidating: boolean;
  revalidationPromise?: Promise<void>;
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function getCacheKey(name: string): string {
  return `${CACHE_PREFIX}${name}`;
}

export function getCachedEntry<T>(key: string): StaleCacheEntry<T> | null {
  const storage = getStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<CacheEntry<T>> | null;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.expiresAt !== "number" ||
      typeof parsed.updatedAt !== "number" ||
      !("data" in parsed)
    ) {
      storage.removeItem(key);
      return null;
    }

    return {
      data: parsed.data as T,
      updatedAt: parsed.updatedAt,
      expiresAt: parsed.expiresAt,
      isStale: Date.now() > parsed.expiresAt,
    };
  } catch {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage cleanup failure
    }
    return null;
  }
}

export function getCached<T>(key: string): CacheEntry<T> | null {
  const entry = getCachedEntry<T>(key);
  if (!entry || entry.isStale) {
    return null;
  }
  return {
    data: entry.data,
    updatedAt: entry.updatedAt,
    expiresAt: entry.expiresAt,
  };
}

export function setCached<T>(
  key: string,
  data: T,
  ttlMs: number
): CacheEntry<T> {
  const now = Date.now();
  const entry: CacheEntry<T> = {
    data,
    updatedAt: now,
    expiresAt: now + ttlMs,
  };

  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(key, JSON.stringify(entry));
    } catch {
      // Ignore QuotaExceededError or private browsing storage restrictions
    }
  }
  revalidatedThisSession.add(key);
  emitCacheChange();

  return entry;
}

export function invalidateCache(key: string): void {
  revalidatedThisSession.delete(key);
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
  emitCacheChange();
}

export function clearAllCache(): void {
  revalidatedThisSession.clear();
  const storage = getStorage();
  if (!storage) return;

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && key.startsWith(CACHE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
  emitCacheChange();
}

/**
 * Reads and deduplicates all cached agenda events across weeks from localStorage
 * (used by GlobalSearchModal and ICS file export).
 */
export function readAllCachedAgendaEvents(): ScheduleEvent[] {
  const storage = getStorage();
  if (!storage) return [];

  const events: ScheduleEvent[] = [];
  const seen = new Set<string>();
  const agendaPrefix = `${CACHE_PREFIX}agenda_`;

  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(agendaPrefix)) continue;
      const entry = getCachedEntry<ScheduleEvent[]>(key);
      if (entry && Array.isArray(entry.data)) {
        for (const ev of entry.data) {
          const uid = String(ev.id || `${ev.start}-${ev.title}`);
          if (!seen.has(uid)) {
            seen.add(uid);
            events.push(ev);
          }
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return events;
}

export function hasDataChanged<T>(prev: T, next: T): boolean {
  try {
    return JSON.stringify(prev) !== JSON.stringify(next);
  } catch {
    return true;
  }
}

export async function fetchWithSWR<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  options?: SwrOptions<T>
): Promise<SwrResult<T>> {
  const forceRefresh = options?.forceRefresh ?? false;
  if (!forceRefresh) {
    const cached = getCachedEntry<T>(key);
    if (cached) {
      const ageMs = Math.max(0, Date.now() - cached.updatedAt);
      const minAge = options?.revalidateMinAgeMs ?? REVALIDATE_MIN_AGE_MS;
      const shouldRevalidate =
        cached.isStale || (!revalidatedThisSession.has(key) && ageMs >= minAge);

      if (!shouldRevalidate) {
        return {
          data: cached.data,
          updatedAt: cached.updatedAt,
          fromCache: true,
          isStale: false,
          isRevalidating: false,
        };
      }

      beginSwrActivity();
      const revalidationPromise = (async () => {
        try {
          const freshData = await fetcher();
          const changed = hasDataChanged(cached.data, freshData);
          const entry = setCached(key, freshData, ttlMs);
          options?.onRevalidate?.({
            data: freshData,
            updatedAt: entry.updatedAt,
            changed,
          });
        } catch (err) {
          options?.onRevalidateError?.(err);
        } finally {
          endSwrActivity();
        }
      })();

      return {
        data: cached.data,
        updatedAt: cached.updatedAt,
        fromCache: true,
        isStale: cached.isStale,
        isRevalidating: true,
        revalidationPromise,
      };
    }
  }

  beginSwrActivity();
  try {
    const data = await fetcher();
    const entry = setCached(key, data, ttlMs);
    return {
      data,
      updatedAt: entry.updatedAt,
      fromCache: false,
      isStale: false,
      isRevalidating: false,
    };
  } finally {
    endSwrActivity();
  }
}

export async function fetchWithCache<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  forceRefresh = false
): Promise<{ data: T; updatedAt: number; fromCache: boolean }> {
  if (!forceRefresh) {
    const cached = getCached<T>(key);
    if (cached) {
      return {
        data: cached.data,
        updatedAt: cached.updatedAt,
        fromCache: true,
      };
    }
  }

  const data = await fetcher();
  const entry = setCached(key, data, ttlMs);
  return {
    data,
    updatedAt: entry.updatedAt,
    fromCache: false,
  };
}
