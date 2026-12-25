import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CACHE_PREFIX,
  CACHE_TTL,
  ISEN_API_BASE_URL,
  IsenApiError,
  clearAllCache,
  fetchWithCache,
  fetchWithSWR,
  getActiveSwrCount,
  getCacheKey,
  getCached,
  getCachedEntry,
  getIsenApiBaseUrl,
  getLatestCacheTimestamp,
  hasDataChanged,
  invalidateCache,
  isEventDetailsEmpty,
  isenApi,
  resetRequestQueueForTests,
  resetRevalidationTracker,
  setCached,
  subscribeSwrActivity,
} from "@/lib/isen-api";

function createMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe("isenApi", () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;

  let mockFetch: ReturnType<typeof vi.fn>;
  let mockStorage: Storage;

  beforeEach(() => {
    resetRequestQueueForTests();
    resetRevalidationTracker();
    mockFetch = vi.fn();
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    mockStorage = createMockStorage();
    Object.defineProperty(globalThis, "window", {
      value: { localStorage: mockStorage },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, "window", {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
    vi.restoreAllMocks();
  });

  describe("endpoints", () => {
    it("login sends POST /token with JSON credentials and returns trimmed plain-text token", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response("  abc-jwt-token-123  \n", {
          status: 200,
          headers: { "Content-Type": "text/plain" },
        })
      );

      const token = await isenApi.login("lucas.martin", "secret");
      expect(token).toBe("abc-jwt-token-123");

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`${ISEN_API_BASE_URL}/token`);
      expect(init.method).toBe("POST");
      expect(init.headers).toEqual({ "Content-Type": "application/json" });
      expect(init.body).toBe(
        JSON.stringify({ username: "lucas.martin", password: "secret" })
      );
    });

    it("getAgenda sends GET /agenda with start/end query params and Token header", async () => {
      const payload = [
        {
          id: "evt-1",
          title: "08:00 - 10:00 - Cloud - M. - Dupont - B204 - CM - (02h00) -  - 1",
          start: "2026-12-01T08:00:00",
          end: "2026-12-01T10:00:00",
          allDay: false,
          editable: false,
          className: "est-cm",
        },
      ];
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(payload), { status: 200 })
      );

      const result = await isenApi.getAgenda("tok-1", 1000, 2000);
      expect(result).toEqual(payload);

      const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`${ISEN_API_BASE_URL}/agenda?start=1000&end=2000`);
      expect(init.method).toBe("GET");
      expect(init.headers).toEqual({ Token: "tok-1" });
    });

    it("getEventDetails encodes eventId, supports week bounds + refresh, and detects empty details", async () => {
      const details = { id: "evt/1", subject: "Cloud" };
      mockFetch
        .mockResolvedValueOnce(
          new Response(JSON.stringify(details), { status: 200 })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify(details), { status: 200 })
        );

      const result = await isenApi.getEventDetails("tok-1", "evt/1");
      expect(result).toEqual(details);

      const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`${ISEN_API_BASE_URL}/agenda/event/evt%2F1`);
      expect(init.headers).toEqual({ Token: "tok-1" });

      await isenApi.getEventDetails("tok-1", "evt/1", {
        startMs: 1000,
        endMs: 2000,
        forceRefresh: true,
      });
      const [urlWithBounds] = mockFetch.mock.calls[1] as [string, RequestInit];
      expect(urlWithBounds).toBe(
        `${ISEN_API_BASE_URL}/agenda/event/evt%2F1?start=1000&end=2000&refresh=true`
      );

      expect(isEventDetailsEmpty(null)).toBe(true);
      expect(
        isEventDetailsEmpty({
          id: "evt/1",
          start: "",
          end: "",
          status: "",
          subject: "",
          type: "",
          description: "",
          isPaper: false,
          rooms: [],
          teachers: [],
          students: [],
          groups: [],
          courseName: "",
          module: "",
        })
      ).toBe(true);
      expect(
        isEventDetailsEmpty({
          id: "evt/1",
          start: "",
          end: "",
          status: "",
          subject: "Cloud",
          type: "",
          description: "",
          isPaper: false,
          rooms: [],
          teachers: [],
          students: [],
          groups: [],
          courseName: "",
          module: "",
        })
      ).toBe(false);
    });

    it("getNotations fetches GET /notations", async () => {
      const notations = [{ code: "26_ISEN_TEST", note: "15" }];
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(notations), { status: 200 })
      );

      const result = await isenApi.getNotations("tok-1");
      expect(result).toEqual(notations);
      expect(mockFetch.mock.calls[0]?.[0]).toBe(
        `${ISEN_API_BASE_URL}/notations`
      );
    });

    it("getClassNotations fetches GET /notations/class", async () => {
      const classNotations = [
        { code: "26_ISEN_TEST", note: "8.00 / 13.00 / 18.00" },
      ];
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(classNotations), { status: 200 })
      );

      const result = await isenApi.getClassNotations("tok-1");
      expect(result).toEqual(classNotations);
      expect(mockFetch.mock.calls[0]?.[0]).toBe(
        `${ISEN_API_BASE_URL}/notations/class`
      );
    });

    it("getAbsences fetches GET /absences", async () => {
      const absences = [{ date: "01/12/2025", reason: "Absence justifiée" }];
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(absences), { status: 200 })
      );

      const result = await isenApi.getAbsences("tok-1");
      expect(result).toEqual(absences);
      expect(mockFetch.mock.calls[0]?.[0]).toBe(
        `${ISEN_API_BASE_URL}/absences`
      );
    });

    it("getPersonalInformations fetches GET /personal-informations", async () => {
      const info = { firstName: "Lucas", name: "Martin" };
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(info), { status: 200 })
      );

      const result = await isenApi.getPersonalInformations("tok-1");
      expect(result).toEqual(info);
      expect(mockFetch.mock.calls[0]?.[0]).toBe(
        `${ISEN_API_BASE_URL}/personal-informations`
      );
    });
  });

  describe("error handling", () => {
    it("maps 400 text/plain response to BAD_REQUEST without throwing JSON parse error", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response("invalid request body", {
          status: 400,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        })
      );

      await expect(isenApi.login("a", "b")).rejects.toMatchObject({
        name: "IsenApiError",
        status: 400,
        code: "BAD_REQUEST",
        message: "invalid request body",
      });
    });

    it("maps 401 JSON error to UNAUTHORIZED", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: "login ou mot de passe invalide" }),
          { status: 401 }
        )
      );

      await expect(isenApi.login("a", "wrong")).rejects.toMatchObject({
        status: 401,
        code: "UNAUTHORIZED",
        message: "login ou mot de passe invalide",
      });
    });

    it("maps 500 with empty body to SESSION_EXPIRED", async () => {
      mockFetch.mockResolvedValueOnce(new Response("", { status: 500 }));

      await expect(isenApi.getNotations("expired")).rejects.toMatchObject({
        status: 500,
        code: "SESSION_EXPIRED",
      });
    });

    it("maps 504 gateway timeout to TIMEOUT", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: "context deadline exceeded" }),
          { status: 504 }
        )
      );

      await expect(isenApi.getNotations("tok")).rejects.toMatchObject({
        status: 504,
        code: "TIMEOUT",
        message: "context deadline exceeded",
      });
    });

    it("maps AbortError to TIMEOUT", async () => {
      const abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      mockFetch.mockRejectedValueOnce(abortErr);

      try {
        await isenApi.getAbsences("tok");
        expect.unreachable("Should have thrown IsenApiError");
      } catch (err) {
        expect(err).toBeInstanceOf(IsenApiError);
        expect((err as IsenApiError).status).toBe(504);
        expect((err as IsenApiError).code).toBe("TIMEOUT");
        expect((err as IsenApiError).cause).toBe(abortErr);
      }
    });

    it("maps TimeoutError to TIMEOUT and passes an AbortSignal with cause preserved", async () => {
      const timeoutErr = new DOMException(
        "The operation was aborted due to timeout",
        "TimeoutError"
      );
      mockFetch.mockRejectedValueOnce(timeoutErr);

      try {
        await isenApi.getAbsences("tok");
        expect.unreachable("Should have thrown IsenApiError");
      } catch (err) {
        expect(err).toBeInstanceOf(IsenApiError);
        expect((err as IsenApiError).status).toBe(504);
        expect((err as IsenApiError).code).toBe("TIMEOUT");
        expect((err as IsenApiError).cause).toBe(timeoutErr);
      }

      const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it("maps network rejection to NETWORK", async () => {
      const networkErr = new TypeError("Failed to fetch");
      mockFetch.mockRejectedValueOnce(networkErr);

      try {
        await isenApi.getAbsences("tok");
        expect.unreachable("Should have thrown IsenApiError");
      } catch (err) {
        expect(err).toBeInstanceOf(IsenApiError);
        expect((err as IsenApiError).status).toBe(0);
        expect((err as IsenApiError).code).toBe("NETWORK");
        expect((err as IsenApiError).cause).toBe(networkErr);
      }
    });
  });

  describe("localStorage TTL cache", () => {
    it("setCached and getCached store and retrieve valid entries", () => {
      const key = getCacheKey("notations");
      expect(key).toBe(`${CACHE_PREFIX}notations`);

      setCached(key, [{ note: "16" }], CACHE_TTL.NOTATIONS);
      const cached = getCached<{ note: string }[]>(key);

      expect(cached).not.toBeNull();
      expect(cached?.data).toEqual([{ note: "16" }]);
      expect(cached?.expiresAt).toBeGreaterThan(cached!.updatedAt);
    });

    it("getCached returns null on expired entries while getCachedEntry preserves stale data for SWR", () => {
      const key = getCacheKey("expired_item");
      const nowSpy = vi.spyOn(Date, "now");
      nowSpy.mockReturnValue(1_000);
      setCached(key, { ok: true }, 500);

      nowSpy.mockReturnValue(2_000);
      expect(getCached(key)).toBeNull();
      const staleEntry = getCachedEntry<{ ok: boolean }>(key);
      expect(staleEntry).not.toBeNull();
      expect(staleEntry?.isStale).toBe(true);
      expect(staleEntry?.data).toEqual({ ok: true });
      expect(mockStorage.getItem(key)).not.toBeNull();
    });

    it("getCached handles malformed JSON safely and removes corrupt key", () => {
      const key = getCacheKey("corrupt");
      mockStorage.setItem(key, "{not-valid-json");

      expect(getCached(key)).toBeNull();
      expect(mockStorage.getItem(key)).toBeNull();
    });

    it("invalidateCache removes a single key", () => {
      const k1 = getCacheKey("one");
      const k2 = getCacheKey("two");
      setCached(k1, 1, 60_000);
      setCached(k2, 2, 60_000);

      invalidateCache(k1);
      expect(getCached(k1)).toBeNull();
      expect(getCached(k2)?.data).toBe(2);
    });

    it("clearAllCache removes only isen_cache_* keys and preserves theme/auth keys", () => {
      mockStorage.setItem("isen_theme", "dark");
      mockStorage.setItem("isen_token", "tok-123");
      mockStorage.setItem("isen_demo", "1");
      setCached(getCacheKey("notations"), [1, 2], 60_000);
      setCached(getCacheKey("absences"), [3], 60_000);

      clearAllCache();

      expect(mockStorage.getItem("isen_theme")).toBe("dark");
      expect(mockStorage.getItem("isen_token")).toBe("tok-123");
      expect(mockStorage.getItem("isen_demo")).toBe("1");
      expect(getCached(getCacheKey("notations"))).toBeNull();
      expect(getCached(getCacheKey("absences"))).toBeNull();
    });

    it("fetchWithCache uses cache on hit and bypasses on forceRefresh", async () => {
      const key = getCacheKey("profile");
      const fetcher = vi
        .fn()
        .mockResolvedValueOnce({ name: "First" })
        .mockResolvedValueOnce({ name: "Second" });

      const first = await fetchWithCache(key, CACHE_TTL.PERSONAL_INFO, fetcher);
      expect(first.fromCache).toBe(false);
      expect(first.data).toEqual({ name: "First" });
      expect(fetcher).toHaveBeenCalledTimes(1);

      const second = await fetchWithCache(key, CACHE_TTL.PERSONAL_INFO, fetcher);
      expect(second.fromCache).toBe(true);
      expect(second.data).toEqual({ name: "First" });
      expect(fetcher).toHaveBeenCalledTimes(1);

      const forced = await fetchWithCache(
        key,
        CACHE_TTL.PERSONAL_INFO,
        fetcher,
        true
      );
      expect(forced.fromCache).toBe(false);
      expect(forced.data).toEqual({ name: "Second" });
      expect(fetcher).toHaveBeenCalledTimes(2);
    });
  });

  describe("adversarial edge cases", () => {
    it("normalizes 200 OK JSON null to [] on array endpoints without throwing BAD_REQUEST", async () => {
      mockFetch
        .mockResolvedValueOnce(new Response("null", { status: 200 }))
        .mockResolvedValueOnce(new Response("null", { status: 200 }))
        .mockResolvedValueOnce(new Response("null", { status: 200 }))
        .mockResolvedValueOnce(new Response("null", { status: 200 }));

      await expect(isenApi.getAgenda("tok", 0, 1000)).resolves.toEqual([]);
      await expect(isenApi.getNotations("tok")).resolves.toEqual([]);
      await expect(isenApi.getClassNotations("tok")).resolves.toEqual([]);
      await expect(isenApi.getAbsences("tok")).resolves.toEqual([]);
    });

    it("throws BAD_REQUEST on 200 OK with invalid JSON or empty body", async () => {
      mockFetch
        .mockResolvedValueOnce(new Response("{not-json", { status: 200 }))
        .mockResolvedValueOnce(new Response("", { status: 200 }));

      await expect(isenApi.getNotations("tok")).rejects.toMatchObject({
        status: 200,
        code: "BAD_REQUEST",
      });
      await expect(isenApi.getAbsences("tok")).rejects.toMatchObject({
        status: 200,
        code: "BAD_REQUEST",
      });
    });

    it("handles login() with empty 200 OK body (SESSION_EXPIRED) and JSON-quoted token", async () => {
      mockFetch
        .mockResolvedValueOnce(new Response("   ", { status: 200 }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify("quoted-tok-xyz"), { status: 200 })
        );

      await expect(isenApi.login("u", "p")).rejects.toMatchObject({
        status: 500,
        code: "SESSION_EXPIRED",
      });

      await expect(isenApi.login("u", "p")).resolves.toBe("quoted-tok-xyz");
    });

    it("maps 403/404 to BAD_REQUEST and 502 to TIMEOUT", async () => {
      mockFetch
        .mockResolvedValueOnce(new Response("Forbidden", { status: 403 }))
        .mockResolvedValueOnce(new Response("Not found", { status: 404 }))
        .mockResolvedValueOnce(new Response("Bad gateway", { status: 502 }));

      await expect(isenApi.getNotations("t")).rejects.toMatchObject({
        status: 403,
        code: "BAD_REQUEST",
      });
      await expect(isenApi.getNotations("t")).rejects.toMatchObject({
        status: 404,
        code: "BAD_REQUEST",
      });
      await expect(isenApi.getNotations("t")).rejects.toMatchObject({
        status: 502,
        code: "TIMEOUT",
      });
    });

    it("getCached evicts valid JSON missing required CacheEntry fields", () => {
      const k1 = getCacheKey("empty_obj");
      const k2 = getCacheKey("empty_arr");
      mockStorage.setItem(k1, "{}");
      mockStorage.setItem(k2, "[]");

      expect(getCached(k1)).toBeNull();
      expect(getCached(k2)).toBeNull();
      expect(mockStorage.getItem(k1)).toBeNull();
      expect(mockStorage.getItem(k2)).toBeNull();
    });

    it("setCached handles QuotaExceededError gracefully without throwing", () => {
      vi.spyOn(mockStorage, "setItem").mockImplementation(() => {
        throw new DOMException("QuotaExceededError", "QuotaExceededError");
      });

      const entry = setCached(getCacheKey("big"), { x: 1 }, 60_000);
      expect(entry.data).toEqual({ x: 1 });
      expect(entry.expiresAt).toBeGreaterThan(entry.updatedAt);
    });

    it("cache helpers are SSR-safe when window is undefined", () => {
      delete (globalThis as { window?: unknown }).window;

      expect(getCached(getCacheKey("ssr"))).toBeNull();
      const entry = setCached(getCacheKey("ssr"), [1], 60_000);
      expect(entry.data).toEqual([1]);
      expect(() => invalidateCache(getCacheKey("ssr"))).not.toThrow();
      expect(() => clearAllCache()).not.toThrow();
    });

    it("maps PrimeFaces 500 scraping error to TIMEOUT (not SESSION_EXPIRED) and retries once", async () => {
      const primeFacesErr = JSON.stringify({
        error: "expected element type <partial-response> but have <html>",
      });
      mockFetch
        .mockResolvedValueOnce(new Response(primeFacesErr, { status: 500 }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify([{ code: "26_OK", note: "14" }]), {
            status: 200,
          })
        );

      const res = await isenApi.getNotations("tok-retry");
      expect(res).toEqual([{ code: "26_OK", note: "14" }]);
      expect(mockFetch).toHaveBeenCalledTimes(2);

      mockFetch
        .mockResolvedValueOnce(new Response(primeFacesErr, { status: 500 }))
        .mockResolvedValueOnce(new Response(primeFacesErr, { status: 500 }));

      await expect(isenApi.getNotations("tok-fail")).rejects.toMatchObject({
        status: 500,
        code: "TIMEOUT",
      });
    });

    it("serializes concurrent GET requests per token and deduplicates identical in-flight paths", async () => {
      let activeCount = 0;
      let maxConcurrent = 0;

      mockFetch.mockImplementation(async (url: string) => {
        activeCount += 1;
        maxConcurrent = Math.max(maxConcurrent, activeCount);
        await new Promise((r) => setTimeout(r, 15));
        activeCount -= 1;
        return new Response(JSON.stringify(url.includes("personal") ? { name: "X" } : []), {
          status: 200,
        });
      });

      const [a, b, c, d] = await Promise.all([
        isenApi.getNotations("tok-serial"),
        isenApi.getNotations("tok-serial"), // identical path -> deduped
        isenApi.getAbsences("tok-serial"),
        isenApi.getPersonalInformations("tok-serial"),
      ]);

      expect(a).toEqual([]);
      expect(b).toEqual([]);
      expect(c).toEqual([]);
      expect(d).toEqual({ name: "X" });
      expect(maxConcurrent).toBe(1);
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it("resolves LAN API URL dynamically from window.location.hostname when NEXT_PUBLIC_ISEN_API_URL is unset", () => {
      Object.defineProperty(globalThis, "window", {
        value: {
          localStorage: mockStorage,
          location: { protocol: "http:", hostname: "172.16.127.13" },
        },
        configurable: true,
        writable: true,
      });

      expect(getIsenApiBaseUrl()).toBe("http://172.16.127.13:8080/v1");
    });

    it("fetchWithSWR serves fresh cache without network call, revalidates stale/new-session cache in background, and detects changes", async () => {
      expect(hasDataChanged({ a: 1 }, { a: 1 })).toBe(false);
      expect(hasDataChanged({ a: 1 }, { a: 2 })).toBe(true);

      const key = getCacheKey("swr_notes");
      const nowSpy = vi.spyOn(Date, "now");
      nowSpy.mockReturnValue(10_000);

      // 1. Cold cache -> fetches synchronously
      const fetcher = vi
        .fn()
        .mockResolvedValueOnce([{ note: "12" }])
        .mockResolvedValueOnce([{ note: "12" }])
        .mockResolvedValueOnce([{ note: "15" }])
        .mockRejectedValueOnce(new IsenApiError(504, "TIMEOUT", "offline"));

      const cold = await fetchWithSWR(key, 60_000, fetcher);
      expect(cold.fromCache).toBe(false);
      expect(cold.isRevalidating).toBe(false);
      expect(cold.data).toEqual([{ note: "12" }]);
      expect(fetcher).toHaveBeenCalledTimes(1);

      // 2. Fresh hit in same session -> no network call
      nowSpy.mockReturnValue(20_000);
      const fresh = await fetchWithSWR(key, 60_000, fetcher);
      expect(fresh.fromCache).toBe(true);
      expect(fresh.isRevalidating).toBe(false);
      expect(fresh.data).toEqual([{ note: "12" }]);
      expect(fetcher).toHaveBeenCalledTimes(1);

      // 3. Page reopened (tracker reset) with age >= 60s -> serves cache immediately & revalidates once (unchanged)
      resetRevalidationTracker();
      nowSpy.mockReturnValue(75_000);
      const onRevalidateUnchanged = vi.fn();
      const reopened = await fetchWithSWR(key, 60_000, fetcher, {
        onRevalidate: onRevalidateUnchanged,
      });
      expect(reopened.fromCache).toBe(true);
      expect(reopened.isStale).toBe(true);
      expect(reopened.isRevalidating).toBe(true);
      expect(reopened.data).toEqual([{ note: "12" }]);
      await reopened.revalidationPromise;
      expect(onRevalidateUnchanged).toHaveBeenCalledWith(
        expect.objectContaining({ changed: false, data: [{ note: "12" }] })
      );

      // 4. Stale cache with updated API payload -> changed: true
      nowSpy.mockReturnValue(200_000);
      const onRevalidateChanged = vi.fn();
      const updated = await fetchWithSWR(key, 60_000, fetcher, {
        onRevalidate: onRevalidateChanged,
      });
      expect(updated.data).toEqual([{ note: "12" }]);
      await updated.revalidationPromise;
      expect(onRevalidateChanged).toHaveBeenCalledWith(
        expect.objectContaining({ changed: true, data: [{ note: "15" }] })
      );
      expect(getCachedEntry<Array<{ note: string }>>(key)?.data).toEqual([
        { note: "15" },
      ]);

      // 5. Background error keeps existing cached data intact
      nowSpy.mockReturnValue(400_000);
      const onRevalidateError = vi.fn();
      const errored = await fetchWithSWR(key, 60_000, fetcher, {
        onRevalidateError,
      });
      expect(errored.data).toEqual([{ note: "15" }]);
      await errored.revalidationPromise;
      expect(onRevalidateError).toHaveBeenCalledTimes(1);
      expect(getCachedEntry<Array<{ note: string }>>(key)?.data).toEqual([
        { note: "15" },
      ]);
    });

    it("tracks in-flight SWR fetches and background revalidations via getActiveSwrCount and getLatestCacheTimestamp", async () => {
      const nowSpy = vi.spyOn(Date, "now");
      nowSpy.mockReturnValue(10_000);
      expect(getActiveSwrCount()).toBe(0);
      expect(getLatestCacheTimestamp()).toBe(0);

      const seenCounts: number[] = [];
      const unsubscribe = subscribeSwrActivity(() => {
        seenCounts.push(getActiveSwrCount());
      });

      try {
        const key = getCacheKey("activity_test");
        let resolveFirst!: (val: string) => void;
        const firstPromise = fetchWithSWR(
          key,
          60_000,
          () =>
            new Promise<string>((resolve) => {
              resolveFirst = resolve;
            })
        );

        expect(getActiveSwrCount()).toBe(1);
        resolveFirst("v1");
        await firstPromise;
        expect(getActiveSwrCount()).toBe(0);
        expect(getLatestCacheTimestamp()).toBe(10_000);

        // Trigger stale background revalidation
        nowSpy.mockReturnValue(100_000);
        let resolveBg!: (val: string) => void;
        const staleRes = await fetchWithSWR(
          key,
          60_000,
          () =>
            new Promise<string>((resolve) => {
              resolveBg = resolve;
            })
        );
        expect(staleRes.isRevalidating).toBe(true);
        expect(getActiveSwrCount()).toBe(1);
        resolveBg("v2");
        await staleRes.revalidationPromise;
        expect(getActiveSwrCount()).toBe(0);
        expect(getLatestCacheTimestamp()).toBe(100_000);
        expect(seenCounts).toEqual([1, 0, 1, 0]);
      } finally {
        unsubscribe();
      }
    });
  });

  describe("getPersonalPhoto", () => {
    it("fetches binary image from /personal-informations/photo and returns a base64 data URI", async () => {
      const sampleBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
      mockFetch.mockResolvedValueOnce(
        new Response(sampleBytes, {
          status: 200,
          headers: { "Content-Type": "image/jpeg" },
        })
      );

      const uri = await isenApi.getPersonalPhoto("tok-photo");
      expect(uri).toBe("data:image/jpeg;base64,/9j/4A==");
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/personal-informations/photo"),
        expect.objectContaining({
          method: "GET",
          headers: { Token: "tok-photo" },
        })
      );
    });

    it("returns null on HTTP 404 when no profile photo exists on WebAurion", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "not found" }), { status: 404 })
      );

      await expect(isenApi.getPersonalPhoto("tok-photo")).resolves.toBeNull();
    });
  });
});
