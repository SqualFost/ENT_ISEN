"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  GraduationCap,
  SlidersHorizontal,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Search,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  CACHE_TTL,
  IsenApiError,
  fetchWithCache,
  getCacheKey,
  isenApi,
} from "@/lib/isen-api";
import { DEMO_CLASS_NOTATIONS, DEMO_NOTATIONS } from "@/lib/demo-data";
import {
  getMajors,
  getSemesters,
  getStructure,
  getYears,
  resolveStructureKey,
  type StructureSelection,
} from "@/data/structures_notes";
import {
  autoDetectCursus,
  computeGrades,
  parseGradeValue,
  stripYearPrefix,
  type ClassStats,
  type ComputedEvaluation,
  type ComputedUe,
} from "@/lib/grades-engine";
import type { ClassNotation, Notation } from "@/types/isen";

const CURSUS_STORAGE_KEY = "isen_selected_cursus";

function readSavedCursus(): StructureSelection | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CURSUS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StructureSelection> | null;
    if (
      parsed &&
      typeof parsed.year === "string" &&
      typeof parsed.semester === "string" &&
      typeof parsed.major === "string" &&
      resolveStructureKey(parsed.year, parsed.semester, parsed.major)
    ) {
      return {
        year: parsed.year,
        semester: parsed.semester,
        major: parsed.major,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveCursus(selection: StructureSelection): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CURSUS_STORAGE_KEY, JSON.stringify(selection));
  } catch {
    // Ignore localStorage errors
  }
}

function getFallbackCursus(): StructureSelection {
  const years = getYears();
  const year = years[0] ?? "";
  const semesters = getSemesters(year);
  const semester = semesters[0] ?? "";
  const majors = getMajors(year, semester);
  const major = majors[0] ?? "";
  return { year, semester, major };
}

function parseFrenchDateMs(dateStr: unknown): number {
  if (typeof dateStr !== "string") return 0;
  const m = dateStr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return 0;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
}

function ClassStatsBar({
  stats,
  studentNote,
}: {
  stats: ClassStats;
  studentNote: number | null;
}) {
  const min = stats.min;
  const avg = stats.avg;
  const max = stats.max;
  if (min === null && avg === null && max === null) return null;

  return (
    <div className="mt-2 rounded-xl bg-[var(--bg-page)] px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--text-secondary)]">
        <span className="tabular-nums">
          Min : <strong className="text-[var(--text-primary)]">{min !== null ? min.toFixed(2) : "—"}</strong>
        </span>
        <span className="tabular-nums">
          Moy. classe :{" "}
          <strong className="text-[var(--text-primary)]">
            {avg !== null ? avg.toFixed(2) : "—"}
          </strong>
        </span>
        <span className="tabular-nums">
          Max : <strong className="text-[var(--text-primary)]">{max !== null ? max.toFixed(2) : "—"}</strong>
        </span>
      </div>
      <div className="relative mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
        {min !== null && max !== null && max > min && (
          <div
            className="absolute top-0 bottom-0 rounded-full bg-[#80b8d3]/50"
            style={{
              left: `${(min / 20) * 100}%`,
              width: `${((max - min) / 20) * 100}%`,
            }}
          />
        )}
        {avg !== null && (
          <div
            className="absolute top-0 bottom-0 w-1 -translate-x-1/2 rounded-full bg-[#26264c] dark:bg-[#80b8d3]"
            style={{ left: `${(avg / 20) * 100}%` }}
            title={`Moyenne classe : ${avg.toFixed(2)}`}
          />
        )}
        {studentNote !== null && (
          <div
            className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full bg-[#e70021]"
            style={{ left: `${(studentNote / 20) * 100}%` }}
            title={`Votre note : ${studentNote.toFixed(2)}`}
          />
        )}
      </div>
    </div>
  );
}

function EvaluationRow({
  ev,
  isSimulatorMode,
  draftValue,
  overrideValue,
  onOverrideChange,
}: {
  ev: ComputedEvaluation;
  isSimulatorMode: boolean;
  draftValue: string | undefined;
  overrideValue: number | null | undefined;
  onOverrideChange: (evalId: string, raw: string) => void;
}) {
  const displayValue =
    draftValue !== undefined
      ? draftValue
      : overrideValue !== undefined && overrideValue !== null
        ? String(overrideValue)
        : "";

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-[var(--text-primary)] [overflow-wrap:anywhere]">
              {ev.name}
            </span>
            <span className="rounded-md bg-[var(--bg-page)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
              Coeff {ev.coeff}
            </span>
            {ev.source === "simulation" && (
              <span className="rounded-md bg-[#80b8d3]/20 px-2 py-0.5 text-[11px] font-semibold text-[#26264c] dark:text-[#80b8d3]">
                Simulation
              </span>
            )}
            {ev.source === "retake" && (
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                Rattrapage
              </span>
            )}
            {ev.source === "missing" && (
              <span className="rounded-md bg-[var(--bg-page)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                Manquante
              </span>
            )}
          </div>

          {(ev.date || ev.teachers?.length || ev.comments) && (
            <div className="mt-1 space-y-0.5 text-xs text-[var(--text-secondary)]">
              {(ev.date || (ev.teachers && ev.teachers.length > 0)) && (
                <p className="[overflow-wrap:anywhere]">
                  {[ev.date, ev.teachers?.join(", ")].filter(Boolean).join(" · ")}
                </p>
              )}
              {ev.comments && (
                <p className="italic text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                  « {ev.comments} »
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {isSimulatorMode && (
            <div className="flex items-center gap-1.5">
              <label htmlFor={`sim-${ev.id}`} className="sr-only">
                Note simulée pour {ev.name}
              </label>
              <input
                id={`sim-${ev.id}`}
                type="text"
                inputMode="decimal"
                placeholder={ev.apiNote !== null ? ev.apiNote.toFixed(2) : "—"}
                value={displayValue}
                onChange={(e) => onOverrideChange(ev.id, e.target.value)}
                className="min-h-[44px] w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 text-center text-sm font-semibold tabular-nums text-[var(--text-primary)] focus:border-[#26264c] focus:outline-none focus:ring-2 focus:ring-[#80b8d3]/40 dark:focus:border-[#80b8d3]"
              />
            </div>
          )}

          <div className="min-w-[64px] text-right">
            <span
              className={`font-display text-lg font-bold tabular-nums ${
                ev.effectiveNote === null
                  ? "text-[var(--text-secondary)]"
                  : ev.effectiveNote < 6
                    ? "text-[#dc3545] dark:text-[#ff5c6c]"
                    : ev.effectiveNote >= 10
                      ? "text-[#1f8f4e] dark:text-[#34c774]"
                      : "text-[#d98a00] dark:text-[#f5b038]"
              }`}
            >
              {ev.effectiveNote !== null ? ev.effectiveNote.toFixed(2) : "—"}
            </span>
            <span className="text-xs text-[var(--text-secondary)]"> /20</span>
          </div>
        </div>
      </div>

      {ev.classStats && (
        <ClassStatsBar stats={ev.classStats} studentNote={ev.effectiveNote} />
      )}
    </div>
  );
}

function UeAccordion({
  ue,
  isExpanded,
  onToggle,
  isSimulatorMode,
  drafts,
  overrides,
  onOverrideChange,
}: {
  ue: ComputedUe;
  isExpanded: boolean;
  onToggle: () => void;
  isSimulatorMode: boolean;
  drafts: Record<string, string>;
  overrides: Record<string, number | null>;
  onOverrideChange: (evalId: string, raw: string) => void;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-page)]/60 cursor-pointer sm:px-5"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              {ue.ue}
            </h3>
            <span className="rounded-md bg-[var(--bg-page)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
              {ue.ects} ECTS
            </span>
            {ue.isValidated ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 px-2 py-0.5 text-xs font-semibold text-[#1f8f4e] dark:text-[#34c774]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Validée
              </span>
            ) : ue.isComplete ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-red-500/12 px-2 py-0.5 text-xs font-semibold text-[#dc3545] dark:text-[#ff5c6c]">
                <XCircle className="h-3.5 w-3.5" />
                Non validée
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/12 px-2 py-0.5 text-xs font-semibold text-[#d98a00] dark:text-[#f5b038]">
                <Clock className="h-3.5 w-3.5" />
                En cours
              </span>
            )}
            {ue.retakeApplied && (
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                Plafonnée à 10
              </span>
            )}
            {ue.hasEliminatoryNote && (
              <span className="inline-flex items-center gap-1 rounded-md bg-red-500/15 px-2 py-0.5 text-xs font-semibold text-[#dc3545] dark:text-[#ff5c6c]">
                <AlertTriangle className="h-3.5 w-3.5" />
                Note &lt; 6
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="text-right">
            <span className="font-display text-lg font-bold tabular-nums text-[var(--text-primary)]">
              {ue.moyenne !== null ? ue.moyenne.toFixed(2) : "—"}
            </span>
            <span className="text-xs text-[var(--text-secondary)]"> /20</span>
          </div>
          {isExpanded ? (
            <ChevronUp className="h-5 w-5 text-[var(--text-secondary)]" />
          ) : (
            <ChevronDown className="h-5 w-5 text-[var(--text-secondary)]" />
          )}
        </div>
      </button>

      {isExpanded && (
        <div className="space-y-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/50 p-4 sm:p-5">
          {ue.matieres.map((matiere) => (
            <div key={matiere.id} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">
                    {matiere.name}
                  </h4>
                  <span className="text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                    Coeff {matiere.coeff}
                  </span>
                  {matiere.retakeApplied && (
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      Rattrapage appliqué
                    </span>
                  )}
                  {matiere.isEliminatory && (
                    <span className="rounded-md bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-[#dc3545] dark:text-[#ff5c6c]">
                      Éliminatoire (&lt; 6)
                    </span>
                  )}
                </div>
                <span className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                  {matiere.moyenne !== null ? `${matiere.moyenne.toFixed(2)} /20` : "—"}
                </span>
              </div>

              <div className="space-y-2">
                {matiere.evaluations.map((ev) => (
                  <EvaluationRow
                    key={ev.id}
                    ev={ev}
                    isSimulatorMode={isSimulatorMode}
                    draftValue={drafts[ev.id]}
                    overrideValue={overrides[ev.id]}
                    onOverrideChange={onOverrideChange}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function NotesPage() {
  const {
    token,
    isDemo,
    isAuthenticated,
    isLoading,
    lastUpdated,
    handleAuthError,
  } = useAuth();

  const [fetchedNotations, setFetchedNotations] = useState<Notation[]>([]);
  const [fetchedClassNotations, setFetchedClassNotations] = useState<
    ClassNotation[]
  >([]);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const [userSelection, setUserSelection] = useState<StructureSelection | null>(
    () => readSavedCursus()
  );
  const [isSimulatorMode, setIsSimulatorMode] = useState(false);
  const [showRattrapages, setShowRattrapages] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, number | null>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<"maquette" | "all">("maquette");
  const [searchQuery, setSearchQuery] = useState("");
  const [collapsedUes, setCollapsedUes] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;

    let cancelled = false;
    const load = async () => {
      setIsFetching(true);
      setError(null);
      try {
        const [notationsRes, classRes] = await Promise.all([
          fetchWithCache(
            getCacheKey("notations"),
            CACHE_TTL.NOTATIONS,
            () => isenApi.getNotations(token)
          ),
          fetchWithCache(
            getCacheKey("class_notations"),
            CACHE_TTL.CLASS_NOTATIONS,
            () => isenApi.getClassNotations(token)
          ),
        ]);
        if (!cancelled) {
          setFetchedNotations(notationsRes.data);
          setFetchedClassNotations(classRes.data);
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled) {
          setError(
            err instanceof IsenApiError
              ? err.message
              : "Impossible de charger les notes."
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
  }, [
    isLoading,
    isAuthenticated,
    isDemo,
    token,
    lastUpdated.notations,
    lastUpdated.classNotations,
    retryTick,
    handleAuthError,
  ]);

  const notations = useMemo(
    () => (isDemo ? DEMO_NOTATIONS : fetchedNotations),
    [isDemo, fetchedNotations]
  );
  const classNotations = useMemo(
    () => (isDemo ? DEMO_CLASS_NOTATIONS : fetchedClassNotations),
    [isDemo, fetchedClassNotations]
  );

  const detectedCursus = useMemo(
    () => autoDetectCursus(notations),
    [notations]
  );

  const activeSelection: StructureSelection = useMemo(() => {
    if (
      userSelection &&
      resolveStructureKey(
        userSelection.year,
        userSelection.semester,
        userSelection.major
      )
    ) {
      return userSelection;
    }
    return detectedCursus ?? getFallbackCursus();
  }, [userSelection, detectedCursus]);

  const years = useMemo(() => getYears(), []);
  const semesters = useMemo(
    () => getSemesters(activeSelection.year),
    [activeSelection.year]
  );
  const majors = useMemo(
    () => getMajors(activeSelection.year, activeSelection.semester),
    [activeSelection.year, activeSelection.semester]
  );

  const structure = useMemo(
    () =>
      getStructure(
        activeSelection.year,
        activeSelection.semester,
        activeSelection.major
      ),
    [activeSelection]
  );

  const result = useMemo(
    () =>
      computeGrades(structure, {
        notations,
        classNotations,
        overrides: isSimulatorMode ? overrides : undefined,
        showRattrapages,
        semesterFilter: activeSelection.semester,
      }),
    [
      structure,
      notations,
      classNotations,
      isSimulatorMode,
      showRattrapages,
      overrides,
      activeSelection.semester,
    ]
  );

  const handleYearChange = (nextYear: string) => {
    const nextSemesters = getSemesters(nextYear);
    const nextSem = nextSemesters[0] ?? "";
    const nextMajors = getMajors(nextYear, nextSem);
    const nextMajor = nextMajors[0] ?? "";
    const next: StructureSelection = {
      year: nextYear,
      semester: nextSem,
      major: nextMajor,
    };
    setUserSelection(next);
    saveCursus(next);
    setOverrides({});
    setDrafts({});
  };

  const handleSemesterChange = (nextSem: string) => {
    const nextMajors = getMajors(activeSelection.year, nextSem);
    const nextMajor = nextMajors[0] ?? "";
    const next: StructureSelection = {
      year: activeSelection.year,
      semester: nextSem,
      major: nextMajor,
    };
    setUserSelection(next);
    saveCursus(next);
    setOverrides({});
    setDrafts({});
  };

  const handleMajorChange = (nextMajor: string) => {
    const next: StructureSelection = {
      ...activeSelection,
      major: nextMajor,
    };
    setUserSelection(next);
    saveCursus(next);
    setOverrides({});
    setDrafts({});
  };

  const handleOverrideChange = (evalId: string, raw: string) => {
    const normalized = raw.trim().replace(",", ".");
    if (normalized === "") {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[evalId];
        return next;
      });
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[evalId];
        return next;
      });
      return;
    }

    if (!/^\d*\.?\d*$/.test(normalized)) {
      return;
    }

    if (normalized === "." || normalized.endsWith(".")) {
      const prefixNum =
        normalized === "." ? 0 : Number(normalized.slice(0, -1));
      if (Number.isFinite(prefixNum) && prefixNum >= 0 && prefixNum <= 20) {
        setDrafts((prev) => ({ ...prev, [evalId]: raw }));
      }
      return;
    }

    const num = Number(normalized);
    if (Number.isFinite(num) && num >= 0 && num <= 20) {
      setDrafts((prev) => ({ ...prev, [evalId]: raw }));
      setOverrides((prev) => ({ ...prev, [evalId]: num }));
    }
  };

  const classAvgMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const cn of classNotations) {
      const avg = parseGradeValue(cn.average ?? cn.avg ?? cn.classAverage);
      if (avg !== null && cn.code) {
        map.set(cn.code.trim(), avg);
        map.set(stripYearPrefix(cn.code.trim()), avg);
      }
    }
    return map;
  }, [classNotations]);

  const sortedFilteredNotations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...notations]
      .sort((a, b) => parseFrenchDateMs(b.date) - parseFrenchDateMs(a.date))
      .filter((n) => {
        if (!q) return true;
        const name = typeof n.name === "string" ? n.name : "";
        const code = typeof n.code === "string" ? n.code : "";
        const comments = typeof n.comments === "string" ? n.comments : "";
        const teachers = Array.isArray(n.teachers) ? n.teachers : [];
        return (
          name.toLowerCase().includes(q) ||
          code.toLowerCase().includes(q) ||
          comments.toLowerCase().includes(q) ||
          teachers.some((t) => typeof t === "string" && t.toLowerCase().includes(q))
        );
      });
  }, [notations, searchQuery]);

  const hasOverrides = Object.keys(overrides).length > 0;

  return (
    <AppShell title="Notes & Moyenne">
      <div className="space-y-5">
        {error && (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0 text-[#e70021]" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setRetryTick((t) => t + 1)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#e70021] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b4001a] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Réessayer
            </button>
          </div>
        )}

        {/* Cursus Selectors */}
        <section
          aria-label="Sélection du cursus"
          className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs sm:grid-cols-3"
        >
          <div>
            <label
              htmlFor="select-year"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Année
            </label>
            <select
              id="select-year"
              value={activeSelection.year}
              onChange={(e) => handleYearChange(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm font-medium text-[var(--text-primary)] focus:border-[#26264c] focus:outline-none dark:focus:border-[#80b8d3]"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="select-semester"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Semestre
            </label>
            <select
              id="select-semester"
              value={activeSelection.semester}
              onChange={(e) => handleSemesterChange(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm font-medium text-[var(--text-primary)] focus:border-[#26264c] focus:outline-none dark:focus:border-[#80b8d3]"
            >
              {semesters.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="select-major"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Majeure / Parcours
            </label>
            <select
              id="select-major"
              value={activeSelection.major}
              onChange={(e) => handleMajorChange(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm font-medium text-[var(--text-primary)] focus:border-[#26264c] focus:outline-none dark:focus:border-[#80b8d3]"
            >
              {majors.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Summary Banner & Simulator Toggle */}
        <section
          aria-label="Résumé du semestre"
          className="rounded-2xl bg-[#26264c] p-5 text-white shadow-md dark:bg-[#14162b]"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#80b8d3]">
                  Moyenne du semestre
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-display text-3xl font-bold tabular-nums text-white">
                    {result.stats.moyenne !== null
                      ? result.stats.moyenne.toFixed(2)
                      : "—"}
                  </span>
                  <span className="text-sm text-white/75">/ 20</span>
                  {isSimulatorMode && result.delta !== undefined && (
                    <span
                      className={`ml-1 rounded-lg px-2 py-0.5 text-xs font-bold tabular-nums ${
                        result.delta >= 0
                          ? "bg-emerald-500/25 text-emerald-200"
                          : "bg-[#e70021]/40 text-red-100"
                      }`}
                    >
                      {result.delta >= 0 ? "+" : ""}
                      {result.delta.toFixed(2)} pts
                    </span>
                  )}
                </div>
              </div>

              <div className="h-10 w-px bg-white/15 hidden sm:block" />

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#80b8d3]">
                  ECTS validés
                </p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums text-white">
                  {result.stats.ects}{" "}
                  <span className="text-sm font-normal text-white/75">
                    / {result.stats.totalEcts}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={showRattrapages}
                onClick={() => setShowRattrapages((prev) => !prev)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  showRattrapages
                    ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
                    : "bg-white/12 text-white hover:bg-white/20"
                }`}
              >
                <RefreshCw className="h-4 w-4" />
                <span>Rattrapages</span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={isSimulatorMode}
                onClick={() => setIsSimulatorMode((prev) => !prev)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  isSimulatorMode
                    ? "bg-[#e70021] text-white hover:bg-[#b4001a]"
                    : "bg-white/12 text-white hover:bg-white/20"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>Mode Simulateur</span>
              </button>

              {isSimulatorMode && hasOverrides && (
                <button
                  type="button"
                  onClick={() => {
                    setOverrides({});
                    setDrafts({});
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/25 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Réinitialiser</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* View Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Affichage des notes"
            className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "maquette"}
              onClick={() => setActiveTab("maquette")}
              className={`min-h-[44px] rounded-lg px-4 text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === "maquette"
                  ? "bg-[#26264c] text-white dark:bg-[#e70021]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Maquette
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "all"}
              onClick={() => setActiveTab("all")}
              className={`min-h-[44px] rounded-lg px-4 text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === "all"
                  ? "bg-[#26264c] text-white dark:bg-[#e70021]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Toutes les notes ({notations.length})
            </button>
          </div>
        </div>

        {/* Main Content */}
        {isFetching && !isDemo && notations.length === 0 ? (
          <div className="space-y-3">
            <div className="h-24 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
            <div className="h-24 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
          </div>
        ) : activeTab === "maquette" ? (
          <div className="space-y-4">
            {result.ues.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
                Aucune maquette disponible pour cette sélection.
              </div>
            ) : (
              result.ues.map((ue) => {
                const isExpanded = !collapsedUes[ue.ue];
                return (
                  <UeAccordion
                    key={ue.ue}
                    ue={ue}
                    isExpanded={isExpanded}
                    onToggle={() =>
                      setCollapsedUes((prev) => ({
                        ...prev,
                        [ue.ue]: isExpanded,
                      }))
                    }
                    isSimulatorMode={isSimulatorMode}
                    drafts={drafts}
                    overrides={overrides}
                    onOverrideChange={handleOverrideChange}
                  />
                );
              })
            )}

            {/* Notes hors maquette */}
            {result.outsideStructure.length > 0 && (
              <section
                aria-label="Notes hors maquette"
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs"
              >
                <div className="mb-3 flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-[#80b8d3]" />
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Notes hors maquette ({result.outsideStructure.length})
                  </h3>
                </div>
                <div className="space-y-2.5">
                  {result.outsideStructure.map((item, idx) => (
                    <div
                      key={`${item.code}-${idx}`}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[var(--text-primary)] [overflow-wrap:anywhere]">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                            {[item.date, item.code, item.teachers.join(", ")]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {item.comments && (
                            <p className="mt-1 text-xs italic text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                              « {item.comments} »
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 font-display text-lg font-bold tabular-nums text-[var(--text-primary)]">
                          {item.note.toFixed(2)}
                          <span className="text-xs font-normal text-[var(--text-secondary)]">
                            {" "}
                            /20
                          </span>
                        </span>
                      </div>
                      {item.classStats && (
                        <ClassStatsBar
                          stats={item.classStats}
                          studentNote={item.note}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une note, un code, un enseignant..."
                aria-label="Rechercher dans toutes les notes"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 pr-4 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:border-[#26264c] focus:outline-none dark:focus:border-[#80b8d3]"
              />
            </div>

            {sortedFilteredNotations.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
                Aucune note ne correspond à votre recherche.
              </div>
            ) : (
              <div className="space-y-2.5">
                {sortedFilteredNotations.map((n, idx) => {
                  const val = parseGradeValue(n.note);
                  const code = typeof n.code === "string" ? n.code.trim() : "";
                  const classAvg =
                    (code
                      ? classAvgMap.get(code) ??
                        classAvgMap.get(stripYearPrefix(code))
                      : undefined) ?? null;
                  const teachersList = Array.isArray(n.teachers)
                    ? n.teachers.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
                    : [];

                  return (
                    <div
                      key={`${code}-${n.date ?? ""}-${idx}`}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-[var(--text-primary)] [overflow-wrap:anywhere]">
                            {n.name || "Évaluation"}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                            {[n.date, code, teachersList.join(", ")]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {n.comments && (
                            <p className="mt-1 text-xs italic text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                              « {n.comments} »
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="font-display text-lg font-bold tabular-nums text-[var(--text-primary)]">
                            {val !== null ? val.toFixed(2) : n.note || "—"}
                          </span>
                          <span className="text-xs text-[var(--text-secondary)]">
                            {" "}
                            /20
                          </span>
                          {classAvg !== null && (
                            <p className="text-xs tabular-nums text-[var(--text-secondary)]">
                              Cl. {classAvg.toFixed(2)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
