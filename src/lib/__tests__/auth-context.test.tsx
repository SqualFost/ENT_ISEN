import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";

// Minimal React hook harness in Node so AuthProvider executes its real hooks/effects
const hookState = {
  slots: [] as unknown[],
  index: 0,
  effects: [] as Array<{ fn: () => void | (() => void); deps?: unknown[]; prevDeps?: unknown[]; cleanup?: () => void }>,
  contextValue: undefined as unknown,
  onRender: null as (() => void) | null,
};

function depsChanged(a?: unknown[], b?: unknown[]): boolean {
  if (!a || !b || a.length !== b.length) return true;
  return a.some((v, i) => !Object.is(v, b[i]));
}

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    default: {
      ...actual,
      createContext: <T,>(defaultVal: T) => {
        const ctx = {
          _currentValue: defaultVal,
          Provider: ({ value, children }: { value: T; children?: React.ReactNode }) => {
            hookState.contextValue = value;
            return children ?? null;
          },
        };
        return ctx;
      },
    },
    createContext: <T,>(defaultVal: T) => {
      const ctx = {
        _currentValue: defaultVal,
        Provider: ({ value, children }: { value: T; children?: React.ReactNode }) => {
          hookState.contextValue = value;
          return children ?? null;
        },
      };
      return ctx;
    },
    useContext: () => hookState.contextValue,
    useState: <T,>(init: T | (() => T)) => {
      const idx = hookState.index++;
      if (!(idx in hookState.slots)) {
        hookState.slots[idx] = typeof init === "function" ? (init as () => T)() : init;
      }
      const setState = (next: T | ((prev: T) => T)) => {
        const prev = hookState.slots[idx] as T;
        hookState.slots[idx] =
          typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        hookState.onRender?.();
      };
      return [hookState.slots[idx] as T, setState] as const;
    },
    useRef: <T,>(init: T) => {
      const idx = hookState.index++;
      if (!(idx in hookState.slots)) {
        hookState.slots[idx] = { current: init };
      }
      return hookState.slots[idx] as { current: T };
    },
    useCallback: <T extends (...args: never[]) => unknown>(fn: T) => fn,
    useSyncExternalStore: <T,>(
      _sub: () => () => void,
      getSnapshot: () => T
    ) => getSnapshot(),
    useEffect: (fn: () => void | (() => void), deps?: unknown[]) => {
      const idx = hookState.index++;
      const prev = hookState.effects[idx];
      if (!prev || depsChanged(prev.deps, deps)) {
        hookState.effects[idx] = { fn, deps, prevDeps: prev?.deps, cleanup: prev?.cleanup };
      }
    },
  };
});

const mockReplace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

import { AuthProvider, useAuth, type AuthContextValue } from "@/context/AuthContext";
import { IsenApiError, getCacheKey, getCached, isenApi, setCached } from "@/lib/isen-api";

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

function renderAuthProvider(): AuthContextValue {
  const render = () => {
    hookState.index = 0;
    const element = AuthProvider({ children: null }) as unknown as {
      props: { value: AuthContextValue };
    };
    hookState.contextValue = element.props.value;
    for (const eff of hookState.effects) {
      if (eff) {
        eff.cleanup?.();
        const cleanup = eff.fn();
        eff.cleanup = typeof cleanup === "function" ? cleanup : undefined;
      }
    }
  };
  hookState.onRender = render;
  render();
  return hookState.contextValue as AuthContextValue;
}

describe("AuthContext", () => {
  let mockStorage: Storage;
  const originalWindow = globalThis.window;

  beforeEach(() => {
    hookState.slots = [];
    hookState.index = 0;
    hookState.effects = [];
    hookState.contextValue = undefined;
    hookState.onRender = null;
    mockReplace.mockReset();

    mockStorage = createMockStorage();
    Object.defineProperty(globalThis, "window", {
      value: { localStorage: mockStorage },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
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

  it("useAuth throws outside AuthProvider", () => {
    hookState.contextValue = undefined;
    expect(() => useAuth()).toThrow("useAuth must be used within an AuthProvider");
  });

  it("handles login, loginDemo, and logout transitions and clears isen_selected_cursus", async () => {
    vi.spyOn(isenApi, "login").mockResolvedValueOnce("tok-user-1");
    mockStorage.setItem("isen_selected_cursus", JSON.stringify({ year: "N1", semester: "S1", major: "CIN" }));

    renderAuthProvider();
    let ctx = hookState.contextValue as AuthContextValue;
    expect(ctx.isAuthenticated).toBe(false);

    await ctx.login("lucas.martin", "pass");
    ctx = hookState.contextValue as AuthContextValue;
    expect(ctx.isAuthenticated).toBe(true);
    expect(ctx.token).toBe("tok-user-1");
    expect(ctx.isDemo).toBe(false);
    expect(mockStorage.getItem("isen_token")).toBe("tok-user-1");
    expect(mockStorage.getItem("isen_selected_cursus")).toBeNull();

    mockStorage.setItem("isen_selected_cursus", "stale");
    ctx.loginDemo();
    ctx = hookState.contextValue as AuthContextValue;
    expect(ctx.isDemo).toBe(true);
    expect(ctx.token).toBeNull();
    expect(mockStorage.getItem("isen_demo")).toBe("1");
    expect(mockStorage.getItem("isen_token")).toBeNull();
    expect(mockStorage.getItem("isen_selected_cursus")).toBeNull();

    mockStorage.setItem("isen_selected_cursus", "stale2");
    ctx.logout();
    ctx = hookState.contextValue as AuthContextValue;
    expect(ctx.isAuthenticated).toBe(false);
    expect(ctx.token).toBeNull();
    expect(ctx.isDemo).toBe(false);
    expect(mockStorage.getItem("isen_selected_cursus")).toBeNull();
  });

  it("handleAuthError logs out on 401 and SESSION_EXPIRED 500, but NOT on 504 or TIMEOUT 500", () => {
    mockStorage.setItem("isen_token", "tok-1");
    renderAuthProvider();
    const ctx = hookState.contextValue as AuthContextValue;

    expect(ctx.handleAuthError(new IsenApiError(504, "TIMEOUT", "timeout"))).toBe(false);
    expect(
      ctx.handleAuthError(
        new IsenApiError(500, "TIMEOUT", "expected element type <partial-response> but have <html>")
      )
    ).toBe(false);
    expect(mockReplace).not.toHaveBeenCalled();

    expect(ctx.handleAuthError(new IsenApiError(500, "SESSION_EXPIRED", "expired"))).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith("/login?reason=expired");
    expect((hookState.contextValue as AuthContextValue).isAuthenticated).toBe(false);

    mockReplace.mockReset();
    expect(ctx.handleAuthError(new IsenApiError(401, "UNAUTHORIZED", "unauth"))).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith("/login?reason=expired");
  });

  it("prevents stale in-flight refreshAll from repopulating cache or logging out a new session", async () => {
    vi.spyOn(isenApi, "login").mockResolvedValueOnce("tok-1");
    let resolveNotations!: (v: never[]) => void;
    let rejectAbsences!: (err: unknown) => void;

    vi.spyOn(isenApi, "getAgenda").mockResolvedValueOnce([]);
    vi.spyOn(isenApi, "getNotations").mockImplementationOnce(
      () => new Promise((res) => { resolveNotations = res; })
    );
    vi.spyOn(isenApi, "getClassNotations").mockResolvedValueOnce([]);
    vi.spyOn(isenApi, "getAbsences").mockImplementationOnce(
      () => new Promise((_, rej) => { rejectAbsences = rej; })
    );
    vi.spyOn(isenApi, "getPersonalInformations").mockResolvedValueOnce({} as never);

    renderAuthProvider();
    let ctx = hookState.contextValue as AuthContextValue;
    await ctx.login("u", "p");
    ctx = hookState.contextValue as AuthContextValue;

    const refreshPromise = ctx.refreshAll();

    // User switches to Demo mode while refreshAll is in-flight
    ctx.loginDemo();
    ctx = hookState.contextValue as AuthContextValue;
    expect(ctx.isDemo).toBe(true);

    // Now the stale requests settle (including a 401 on absences!)
    resolveNotations([]);
    rejectAbsences(new IsenApiError(401, "UNAUTHORIZED", "stale 401"));
    await refreshPromise;

    // Demo session must NOT be terminated and cache must NOT be repopulated
    ctx = hookState.contextValue as AuthContextValue;
    expect(ctx.isDemo).toBe(true);
    expect(ctx.isAuthenticated).toBe(true);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(getCached(getCacheKey("notations"))).toBeNull();
  });

  it("refreshAll uses Promise.allSettled so partial 504 still updates lastUpdated for successful endpoints", async () => {
    vi.spyOn(isenApi, "login").mockResolvedValueOnce("tok-2");
    vi.spyOn(isenApi, "getAgenda").mockResolvedValueOnce([]);
    vi.spyOn(isenApi, "getNotations").mockResolvedValueOnce([]);
    vi.spyOn(isenApi, "getClassNotations").mockResolvedValueOnce([]);
    vi.spyOn(isenApi, "getAbsences").mockRejectedValueOnce(
      new IsenApiError(504, "TIMEOUT", "504 timeout")
    );
    vi.spyOn(isenApi, "getPersonalInformations").mockResolvedValueOnce({} as never);

    renderAuthProvider();
    let ctx = hookState.contextValue as AuthContextValue;
    await ctx.login("u", "p");
    ctx = hookState.contextValue as AuthContextValue;

    await expect(ctx.refreshAll()).rejects.toMatchObject({
      status: 504,
      code: "TIMEOUT",
    });

    ctx = hookState.contextValue as AuthContextValue;
    expect(ctx.lastUpdated.notations).toBeTypeOf("number");
    expect(ctx.lastUpdated.agenda).toBeTypeOf("number");
    expect(ctx.lastUpdated.absences).toBeUndefined();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("preserves cache and cursus across 401 expiry and same-user re-login, but clears on different user or logout", async () => {
    vi.spyOn(isenApi, "login")
      .mockResolvedValueOnce("tok-user-a-1")
      .mockResolvedValueOnce("tok-user-a-2")
      .mockResolvedValueOnce("tok-user-b-1");

    renderAuthProvider();
    let ctx = hookState.contextValue as AuthContextValue;

    await ctx.login("Lucas.Martin", "pass1");
    ctx = hookState.contextValue as AuthContextValue;

    setCached(getCacheKey("notations"), [{ code: "TEST", note: "15" }], 60_000);
    mockStorage.setItem(
      "isen_selected_cursus",
      JSON.stringify({ year: "N4", semester: "S7", major: "DEV" })
    );

    // 401 Session expiry should keep cache + cursus + isen_last_user
    expect(ctx.handleAuthError(new IsenApiError(401, "UNAUTHORIZED", "expired"))).toBe(true);
    expect(mockStorage.getItem("isen_token")).toBeNull();
    expect(mockStorage.getItem("isen_last_user")).toBe("lucas.martin");
    expect(getCached(getCacheKey("notations"))?.data).toEqual([
      { code: "TEST", note: "15" },
    ]);

    // Same user re-logs in (case/whitespace insensitive) -> cache & cursus preserved!
    await ctx.login(" lucas.martin ", "pass1");
    ctx = hookState.contextValue as AuthContextValue;
    expect(ctx.token).toBe("tok-user-a-2");
    expect(getCached(getCacheKey("notations"))?.data).toEqual([
      { code: "TEST", note: "15" },
    ]);
    expect(mockStorage.getItem("isen_selected_cursus")).not.toBeNull();

    // Different user logs in -> cache & cursus cleared!
    await ctx.login("alice.dupont", "pass2");
    ctx = hookState.contextValue as AuthContextValue;
    expect(ctx.token).toBe("tok-user-b-1");
    expect(getCached(getCacheKey("notations"))).toBeNull();
    expect(mockStorage.getItem("isen_selected_cursus")).toBeNull();
    expect(mockStorage.getItem("isen_last_user")).toBe("alice.dupont");

    // Explicit logout -> clears cache and isen_last_user
    setCached(getCacheKey("notations"), [{ code: "B", note: "18" }], 60_000);
    ctx.logout();
    expect(getCached(getCacheKey("notations"))).toBeNull();
    expect(mockStorage.getItem("isen_last_user")).toBeNull();
  });
});
