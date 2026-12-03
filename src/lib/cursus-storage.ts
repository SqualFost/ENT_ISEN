"use client";

import { useSyncExternalStore } from "react";
import {
  getMajors,
  getSemesters,
  getYears,
  resolveStructureKey,
  type StructureSelection,
} from "@/data/structures_notes";

export const CURSUS_STORAGE_KEY = "isen_selected_cursus";

const listeners = new Set<() => void>();

let cachedRaw: string | null | undefined;
let cachedParsed: StructureSelection | null = null;

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

/**
 * Reads the persisted cursus selection from localStorage while keeping a stable
 * object reference when the underlying serialized value has not changed.
 */
export function readSavedCursus(): StructureSelection | null {
  if (typeof window === "undefined") return null;

  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(CURSUS_STORAGE_KEY);
  } catch {
    return null;
  }

  if (raw === cachedRaw) {
    return cachedParsed;
  }

  cachedRaw = raw;
  if (!raw) {
    cachedParsed = null;
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<StructureSelection> | null;
    if (
      parsed &&
      typeof parsed.year === "string" &&
      typeof parsed.semester === "string" &&
      typeof parsed.major === "string" &&
      resolveStructureKey(parsed.year, parsed.semester, parsed.major)
    ) {
      cachedParsed = {
        year: parsed.year,
        semester: parsed.semester,
        major: parsed.major,
      };
      return cachedParsed;
    }
  } catch {
    // Ignore malformed JSON
  }

  cachedParsed = null;
  return null;
}

/** Persists a valid cursus selection and notifies active subscribers. */
export function saveCursus(selection: StructureSelection): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(selection);
  try {
    window.localStorage.setItem(CURSUS_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedParsed = resolveStructureKey(
      selection.year,
      selection.semester,
      selection.major
    )
      ? {
          year: selection.year,
          semester: selection.semester,
          major: selection.major,
        }
      : null;
  } catch {
    // Ignore localStorage errors
  }
  notifyListeners();
}

/** Removes the persisted cursus selection and notifies active subscribers. */
export function clearSavedCursus(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CURSUS_STORAGE_KEY);
  } catch {
    // Ignore localStorage errors
  }
  cachedRaw = null;
  cachedParsed = null;
  notifyListeners();
}

/** Returns the default fallback cursus from available structures. */
export function getFallbackCursus(): StructureSelection {
  const years = getYears();
  const year = years[0] ?? "";
  const semesters = getSemesters(year);
  const semester = semesters[0] ?? "";
  const majors = getMajors(year, semester);
  const major = majors[0] ?? "";
  return { year, semester, major };
}

/** Resolves the active cursus prioritizing saved user choice, then auto-detection, then fallback. */
export function resolveActiveCursus(
  saved: StructureSelection | null,
  detected: StructureSelection | null
): StructureSelection {
  if (saved && resolveStructureKey(saved.year, saved.semester, saved.major)) {
    return saved;
  }
  if (
    detected &&
    resolveStructureKey(detected.year, detected.semester, detected.major)
  ) {
    return detected;
  }
  return getFallbackCursus();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CURSUS_STORAGE_KEY) {
      listener();
    }
  };

  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

/** React hook subscribing to persisted cursus changes across components and tabs. */
export function useSavedCursus(): StructureSelection | null {
  return useSyncExternalStore(subscribe, readSavedCursus, () => null);
}
