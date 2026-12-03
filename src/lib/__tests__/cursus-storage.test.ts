import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CURSUS_STORAGE_KEY,
  clearSavedCursus,
  getFallbackCursus,
  readSavedCursus,
  resolveActiveCursus,
  saveCursus,
} from "../cursus-storage";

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
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe("cursus-storage", () => {
  const originalWindow = globalThis.window;
  let mockStorage: Storage;

  beforeEach(() => {
    mockStorage = createMockStorage();
    Object.defineProperty(globalThis, "window", {
      value: { localStorage: mockStorage },
      configurable: true,
      writable: true,
    });
    clearSavedCursus();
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
  });

  it("returns null when storage is empty, malformed, or references an unknown structure", () => {
    expect(readSavedCursus()).toBeNull();

    window.localStorage.setItem(CURSUS_STORAGE_KEY, "{not-valid-json");
    expect(readSavedCursus()).toBeNull();

    window.localStorage.setItem(
      CURSUS_STORAGE_KEY,
      JSON.stringify({ year: "UNKNOWN", semester: "S99", major: "NONE" })
    );
    expect(readSavedCursus()).toBeNull();
  });

  it("persists and returns stable object references across repeated reads", () => {
    const selection = getFallbackCursus();
    saveCursus(selection);

    const firstRead = readSavedCursus();
    const secondRead = readSavedCursus();

    expect(firstRead).toEqual(selection);
    expect(firstRead).toBe(secondRead);
  });

  it("clears persisted cursus and returns null", () => {
    saveCursus(getFallbackCursus());
    expect(readSavedCursus()).not.toBeNull();

    clearSavedCursus();
    expect(window.localStorage.getItem(CURSUS_STORAGE_KEY)).toBeNull();
    expect(readSavedCursus()).toBeNull();
  });

  it("resolves active cursus with precedence saved > detected > fallback", () => {
    const fallback = getFallbackCursus();
    const detected = { year: "ISEN4", semester: "S7", major: "DEV_LOGICIEL" };
    const saved = { year: "N1", semester: "S2", major: "CIN" };

    expect(resolveActiveCursus(saved, detected)).toEqual(saved);
    expect(resolveActiveCursus(null, detected)).toEqual(detected);
    expect(
      resolveActiveCursus(
        { year: "INVALID", semester: "S1", major: "CIN" },
        detected
      )
    ).toEqual(detected);
    expect(resolveActiveCursus(null, null)).toEqual(fallback);
  });
});
