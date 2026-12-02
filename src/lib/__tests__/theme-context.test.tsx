import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";

const hookState = {
  slots: [] as unknown[],
  index: 0,
  effects: [] as Array<{ fn: () => void | (() => void); deps?: unknown[]; cleanup?: () => void }>,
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
      createContext: <T,>(defaultVal: T) => ({
        _currentValue: defaultVal,
        Provider: ({ value, children }: { value: T; children?: React.ReactNode }) => {
          hookState.contextValue = value;
          return children ?? null;
        },
      }),
    },
    createContext: <T,>(defaultVal: T) => ({
      _currentValue: defaultVal,
      Provider: ({ value, children }: { value: T; children?: React.ReactNode }) => {
        hookState.contextValue = value;
        return children ?? null;
      },
    }),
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
    useCallback: <T extends (...args: never[]) => unknown>(fn: T) => fn,
    useSyncExternalStore: <T,>(_sub: () => () => void, getSnapshot: () => T) =>
      getSnapshot(),
    useEffect: (fn: () => void | (() => void), deps?: unknown[]) => {
      const idx = hookState.index++;
      const prev = hookState.effects[idx];
      if (!prev || depsChanged(prev.deps, deps)) {
        hookState.effects[idx] = { fn, deps, cleanup: prev?.cleanup };
      }
    },
  };
});

import { ThemeProvider, useTheme, type Theme } from "@/context/ThemeContext";

interface ThemeCtx {
  theme: Theme;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

function createMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(key: string) { return store.get(key) ?? null; },
    key(index: number) { return Array.from(store.keys())[index] ?? null; },
    removeItem(key: string) { store.delete(key); },
    setItem(key: string, value: string) { store.set(key, value); },
  };
}

function renderThemeProvider(): ThemeCtx {
  const render = () => {
    hookState.index = 0;
    const element = ThemeProvider({ children: null }) as unknown as {
      props: { value: ThemeCtx };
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
  return hookState.contextValue as ThemeCtx;
}

describe("ThemeContext", () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  let mockStorage: Storage;
  let classSet: Set<string>;
  let mediaListener: ((e: MediaQueryListEvent) => void) | null;

  beforeEach(() => {
    hookState.slots = [];
    hookState.index = 0;
    hookState.effects = [];
    hookState.contextValue = undefined;
    hookState.onRender = null;
    mediaListener = null;

    mockStorage = createMockStorage();
    classSet = new Set<string>();

    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: mockStorage,
        matchMedia: () => ({
          matches: false,
          addEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) => {
            mediaListener = cb;
          },
          removeEventListener: () => {
            mediaListener = null;
          },
        }),
      },
      configurable: true,
      writable: true,
    });

    Object.defineProperty(globalThis, "document", {
      value: {
        documentElement: {
          classList: {
            add: (c: string) => classSet.add(c),
            remove: (c: string) => classSet.delete(c),
            contains: (c: string) => classSet.has(c),
          },
        },
      },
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
    if (originalDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      Object.defineProperty(globalThis, "document", {
        value: originalDocument,
        configurable: true,
        writable: true,
      });
    }
  });

  it("useTheme throws outside ThemeProvider", () => {
    hookState.contextValue = undefined;
    expect(() => useTheme()).toThrow("useTheme must be used within a ThemeProvider");
  });

  it("supports setTheme, toggleTheme, localStorage persistence, and dark class updates", () => {
    renderThemeProvider();
    let ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("system");
    expect(ctx.resolvedTheme).toBe("light");
    expect(classSet.has("dark")).toBe(false);

    ctx.toggleTheme();
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("dark");
    expect(ctx.resolvedTheme).toBe("dark");
    expect(mockStorage.getItem("isen_theme")).toBe("dark");
    expect(classSet.has("dark")).toBe(true);

    ctx.setTheme("light");
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("light");
    expect(ctx.resolvedTheme).toBe("light");
    expect(classSet.has("dark")).toBe(false);
  });

  it("reacts to matchMedia system theme changes and ignores corrupted localStorage", () => {
    mockStorage.setItem("isen_theme", "invalid-value");
    renderThemeProvider();
    let ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("system");
    expect(ctx.resolvedTheme).toBe("light");

    expect(mediaListener).not.toBeNull();
    mediaListener?.({ matches: true } as MediaQueryListEvent);
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.resolvedTheme).toBe("dark");
    expect(classSet.has("dark")).toBe(true);
  });
});
