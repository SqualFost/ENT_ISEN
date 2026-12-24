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
  let rootAttributes: Map<string, string>;
  let colorSchemeMetaContent: string;
  let systemMatchesDark: boolean;
  let mediaListener: ((e: MediaQueryListEvent) => void) | null;
  let storageListeners: Set<(e: StorageEvent) => void>;

  beforeEach(() => {
    hookState.slots = [];
    hookState.index = 0;
    hookState.effects = [];
    hookState.contextValue = undefined;
    hookState.onRender = null;
    mediaListener = null;
    storageListeners = new Set();
    systemMatchesDark = false;

    mockStorage = createMockStorage();
    classSet = new Set<string>();
    rootAttributes = new Map<string, string>();
    colorSchemeMetaContent = "light dark";

    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: mockStorage,
        matchMedia: () => ({
          get matches() {
            return systemMatchesDark;
          },
          addEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) => {
            mediaListener = cb;
          },
          removeEventListener: () => {
            mediaListener = null;
          },
        }),
        addEventListener: (event: string, cb: (e: StorageEvent) => void) => {
          if (event === "storage") {
            storageListeners.add(cb);
          }
        },
        removeEventListener: (event: string, cb: (e: StorageEvent) => void) => {
          if (event === "storage") {
            storageListeners.delete(cb);
          }
        },
      },
      configurable: true,
      writable: true,
    });

    const colorSchemeMeta = {
      setAttribute: (name: string, value: string) => {
        if (name === "content") {
          colorSchemeMetaContent = value;
        }
      },
      getAttribute: (name: string) =>
        name === "content" ? colorSchemeMetaContent : null,
    };

    Object.defineProperty(globalThis, "document", {
      value: {
        documentElement: {
          classList: {
            add: (c: string) => classSet.add(c),
            remove: (c: string) => classSet.delete(c),
            contains: (c: string) => classSet.has(c),
          },
          setAttribute: (name: string, value: string) => {
            rootAttributes.set(name, value);
          },
          getAttribute: (name: string) => rootAttributes.get(name) ?? null,
        },
        querySelector: (selector: string) =>
          selector === 'meta[name="color-scheme"]' ? colorSchemeMeta : null,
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
    expect(colorSchemeMetaContent).toBe("light dark");

    ctx.toggleTheme();
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("dark");
    expect(ctx.resolvedTheme).toBe("dark");
    expect(mockStorage.getItem("isen_theme")).toBe("dark");
    expect(classSet.has("dark")).toBe(true);
    expect(colorSchemeMetaContent).toBe("dark");

    ctx.setTheme("light");
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("light");
    expect(ctx.resolvedTheme).toBe("light");
    expect(classSet.has("dark")).toBe(false);
    expect(colorSchemeMetaContent).toBe("light");
  });

  it("syncs meta[name='color-scheme'] and data-theme across system, light, and dark", () => {
    renderThemeProvider();
    let ctx = hookState.contextValue as ThemeCtx;
    expect(colorSchemeMetaContent).toBe("light dark");
    expect(rootAttributes.get("data-theme")).toBe("system");

    ctx.setTheme("dark");
    ctx = hookState.contextValue as ThemeCtx;
    expect(colorSchemeMetaContent).toBe("dark");
    expect(rootAttributes.get("data-theme")).toBe("dark");

    ctx.setTheme("light");
    ctx = hookState.contextValue as ThemeCtx;
    expect(colorSchemeMetaContent).toBe("light");
    expect(rootAttributes.get("data-theme")).toBe("light");

    // Switching back from explicit light to system on a light OS keeps resolvedTheme="light"
    // but must still restore meta[name="color-scheme"] to "light dark".
    ctx.setTheme("system");
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.resolvedTheme).toBe("light");
    expect(colorSchemeMetaContent).toBe("light dark");
    expect(rootAttributes.get("data-theme")).toBe("system");
  });

  it("reverts toggleTheme to system when toggling back to the OS preference", () => {
    // OS is light: system (light) -> toggle -> dark -> toggle -> system (light)
    systemMatchesDark = false;
    renderThemeProvider();
    let ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("system");
    expect(ctx.resolvedTheme).toBe("light");

    ctx.toggleTheme();
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("dark");
    expect(ctx.resolvedTheme).toBe("dark");
    expect(mockStorage.getItem("isen_theme")).toBe("dark");
    expect(colorSchemeMetaContent).toBe("dark");

    ctx.toggleTheme();
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("system");
    expect(ctx.resolvedTheme).toBe("light");
    expect(mockStorage.getItem("isen_theme")).toBe("system");
    expect(classSet.has("dark")).toBe(false);
    expect(colorSchemeMetaContent).toBe("light dark");

    // OS switches to dark: system (dark) -> toggle -> light -> toggle -> system (dark)
    mediaListener?.({ matches: true } as MediaQueryListEvent);
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("system");
    expect(ctx.resolvedTheme).toBe("dark");
    expect(classSet.has("dark")).toBe(true);

    ctx.toggleTheme();
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("light");
    expect(ctx.resolvedTheme).toBe("light");
    expect(mockStorage.getItem("isen_theme")).toBe("light");
    expect(classSet.has("dark")).toBe(false);
    expect(colorSchemeMetaContent).toBe("light");

    ctx.toggleTheme();
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("system");
    expect(ctx.resolvedTheme).toBe("dark");
    expect(mockStorage.getItem("isen_theme")).toBe("system");
    expect(classSet.has("dark")).toBe(true);
    expect(colorSchemeMetaContent).toBe("light dark");
  });

  it("syncs theme changes across tabs via storage events", () => {
    renderThemeProvider();
    let ctx = hookState.contextValue as ThemeCtx;
    expect(storageListeners.size).toBe(1);
    expect(ctx.theme).toBe("system");

    const dispatchStorage = (event: Partial<StorageEvent>) => {
      for (const listener of Array.from(storageListeners)) {
        listener(event as StorageEvent);
      }
    };

    // Unrelated key is ignored
    dispatchStorage({ key: "other_key", newValue: "dark", storageArea: mockStorage });
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("system");

    // Another tab switches to dark
    dispatchStorage({ key: "isen_theme", newValue: "dark", storageArea: mockStorage });
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("dark");
    expect(ctx.resolvedTheme).toBe("dark");
    expect(classSet.has("dark")).toBe(true);
    expect(colorSchemeMetaContent).toBe("dark");

    // Another tab switches to light
    dispatchStorage({ key: "isen_theme", newValue: "light", storageArea: mockStorage });
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("light");
    expect(ctx.resolvedTheme).toBe("light");
    expect(classSet.has("dark")).toBe(false);
    expect(colorSchemeMetaContent).toBe("light");

    // Another tab clears localStorage (key === null) -> falls back to system
    dispatchStorage({ key: null, newValue: null, storageArea: mockStorage });
    ctx = hookState.contextValue as ThemeCtx;
    expect(ctx.theme).toBe("system");
    expect(colorSchemeMetaContent).toBe("light dark");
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
    expect(colorSchemeMetaContent).toBe("light dark");
  });
});
