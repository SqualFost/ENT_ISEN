"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
import {
  ClassRangeBar,
  EctsSegmentedBar,
} from "@/components/ui/AcademicWidgets";
import { useAuth } from "@/context/AuthContext";
import {
  CACHE_TTL,
  IsenApiError,
  fetchWithSWR,
  getCacheKey,
  getCachedEntry,
  isenApi,
} from "@/lib/isen-api";
import { DEMO_CLASS_NOTATIONS, DEMO_NOTATIONS } from "@/lib/demo-data";
import {
  getMajors,
  getSemesters,
  getStructure,
  type StructureSelection,
} from "@/data/structures_notes";
import {
  autoDetectCursus,
  computeGrades,
  parseGradeValue,
  stripYearPrefix,
  type ComputedEvaluation,
  type ComputedUe,
} from "@/lib/grades-engine";
import {
  resolveActiveCursus,
  saveCursus,
  useSavedCursus,
} from "@/lib/cursus-storage";
import type { ClassNotation, Notation } from "@/types/isen";

function parseFrenchDateMs(dateStr: unknown): number {
  if (typeof dateStr !== "string") return 0;
  const m = dateStr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return 0;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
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
  const teachersList = Array.isArray(ev.teachers) ? ev.teachers : [];

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-[var(--text-primary)] [overflow-wrap:anywhere]">
              {ev.name}
            </span>
            <span className="mono-num rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
              Coeff {ev.coeff}
            </span>
            {ev.source === "simulation" && (
              <span className="mono-num rounded border border-[#3a8fb7]/35 bg-[var(--isen-sky-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[#256a8a] dark:text-[#80b8d3]">
                Simulation
              </span>
            )}
            {ev.source === "retake" && (
              <span className="mono-num rounded bg-[var(--status-warning-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--status-warning)]">
                Rattrapage
              </span>
            )}
            {ev.source === "missing" && (
              <span className="mono-num rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                Manquante
              </span>
            )}
          </div>

          {(ev.date || teachersList.length > 0 || ev.comments) && (
            <div className="mt-1 space-y-0.5 text-xs text-[var(--text-secondary)]">
              {(ev.date || teachersList.length > 0) && (
                <p className="[overflow-wrap:anywhere]">
                  {[ev.date, teachersList.join(", ")].filter(Boolean).join(" · ")}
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
                className="mono-num min-h-[44px] w-20 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 text-center text-sm font-semibold text-[var(--text-primary)] focus:border-[#3a8fb7] focus:outline-none focus:ring-2 focus:ring-[#80b8d3]/35 dark:focus:border-[#80b8d3]"
              />
            </div>
          )}

          <div className="min-w-[70px] text-right">
            <span
              className={`mono-num text-lg font-bold ${
                ev.effectiveNote === null
                  ? "text-[var(--text-muted)]"
                  : ev.effectiveNote < 6
                    ? "text-[var(--status-danger)]"
                    : ev.effectiveNote >= 10
                      ? "text-[var(--status-success)]"
                      : "text-[var(--status-warning)]"
              }`}
            >
              {ev.effectiveNote !== null ? ev.effectiveNote.toFixed(2) : "—"}
            </span>
            <span className="mono-num text-xs text-[var(--text-muted)]">
              {" "}
              /20
            </span>
          </div>
        </div>
      </div>

      {ev.classStats && (
        <ClassRangeBar stats={ev.classStats} studentNote={ev.effectiveNote} />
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
  const borderAccent = ue.isValidated
    ? "border-l-[var(--status-success)]"
    : ue.isComplete
      ? "border-l-[var(--status-danger)]"
      : "border-l-[#3a8fb7] dark:border-l-[#80b8d3]";

  return (
    <div
      className={`surface-card overflow-hidden rounded-2xl border-l-[3px] ${borderAccent}`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer sm:px-5"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)] [overflow-wrap:anywhere]">
              {ue.ue}
            </h3>
            <span className="mono-num rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              {ue.ects} ECTS
            </span>
            {ue.isValidated ? (
              <span className="inline-flex items-center gap-1 rounded bg-[var(--status-success-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--status-success)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Validée
              </span>
            ) : ue.isComplete ? (
              <span className="inline-flex items-center gap-1 rounded bg-[var(--status-danger-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--status-danger)]">
                <XCircle className="h-3.5 w-3.5" />
                Non validée
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-[var(--status-warning-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--status-warning)]">
                <Clock className="h-3.5 w-3.5" />
                En cours
              </span>
            )}
            {ue.retakeApplied && (
              <span className="rounded bg-[var(--status-warning-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--status-warning)]">
                Plafonnée à 10
              </span>
            )}
            {ue.hasEliminatoryNote && (
              <span className="inline-flex items-center gap-1 rounded bg-[var(--status-danger-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--status-danger)]">
                <AlertTriangle className="h-3.5 w-3.5" />
                Note &lt; 6
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="text-right">
            <span className="mono-num text-lg font-bold text-[var(--text-primary)]">
              {ue.moyenne !== null ? ue.moyenne.toFixed(2) : "—"}
            </span>
            <span className="mono-num text-xs text-[var(--text-muted)]">
              {" "}
              /20
            </span>
          </div>
          {isExpanded ? (
            <ChevronUp className="h-5 w-5 text-[var(--text-muted)]" />
          ) : (
            <ChevronDown className="h-5 w-5 text-[var(--text-muted)]" />
          )}
        </div>
      </button>

      {isExpanded && (
        <div className="space-y-4 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-4 sm:p-5">
          {ue.matieres.map((matiere) => (
            <div key={matiere.id} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-display text-sm font-bold text-[var(--text-primary)] [overflow-wrap:anywhere]">
                    {matiere.name}
                  </h4>
                  <span className="mono-num text-xs font-medium text-[var(--text-muted)]">
                    Coeff {matiere.coeff}
                  </span>
                  {matiere.retakeApplied && (
                    <span className="rounded bg-[var(--status-warning-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--status-warning)]">
                      Rattrapage appliqué
                    </span>
                  )}
                  {matiere.isEliminatory && (
                    <span className="rounded bg-[var(--status-danger-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--status-danger)]">
                      Éliminatoire (&lt; 6)
                    </span>
                  )}
                </div>
                <span className="mono-num text-sm font-bold text-[var(--text-primary)]">
                  {matiere.moyenne !== null
                    ? `${matiere.moyenne.toFixed(2)} /20`
                    : "—"}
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
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const savedCursus = useSavedCursus();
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
      const notationsKey = getCacheKey("notations");
      const classKey = getCacheKey("class_notations");
      const cachedNotations = getCachedEntry<Notation[]>(notationsKey);
      const cachedClass = getCachedEntry<ClassNotation[]>(classKey);

      if (cachedNotations) {
        setFetchedNotations(cachedNotations.data);
      }
      if (cachedClass) {
        setFetchedClassNotations(cachedClass.data);
      }

      const hasFullCache = Boolean(cachedNotations && cachedClass);
      const hasAnyCache = Boolean(cachedNotations || cachedClass);
      setIsFetching(!hasFullCache);
      setIsRevalidating(false);
      setError(null);

      const onBgError = (err: unknown) => {
        if (!cancelled) {
          handleAuthError(err);
        }
      };

      try {
        const [notationsRes, classRes] = await Promise.all([
          fetchWithSWR(
            notationsKey,
            CACHE_TTL.NOTATIONS,
            () => isenApi.getNotations(token),
            {
              onRevalidate: ({ data, changed }) => {
                if (!cancelled && changed) {
                  setFetchedNotations(data);
                }
              },
              onRevalidateError: onBgError,
            }
          ),
          fetchWithSWR(
            classKey,
            CACHE_TTL.CLASS_NOTATIONS,
            () => isenApi.getClassNotations(token),
            {
              onRevalidate: ({ data, changed }) => {
                if (!cancelled && changed) {
                  setFetchedClassNotations(data);
                }
              },
              onRevalidateError: onBgError,
            }
          ),
        ]);
        if (!cancelled) {
          if (!cachedNotations) {
            setFetchedNotations(notationsRes.data);
          }
          if (!cachedClass) {
            setFetchedClassNotations(classRes.data);
          }
          const bgPromises: Promise<void>[] = [];
          if (notationsRes.isRevalidating && notationsRes.revalidationPromise) {
            bgPromises.push(notationsRes.revalidationPromise);
          }
          if (classRes.isRevalidating && classRes.revalidationPromise) {
            bgPromises.push(classRes.revalidationPromise);
          }
          if (bgPromises.length > 0) {
            setIsRevalidating(true);
            void Promise.allSettled(bgPromises).finally(() => {
              if (!cancelled) {
                setIsRevalidating(false);
              }
            });
          }
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled && !hasAnyCache) {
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

  const activeSelection = useMemo(
    () => resolveActiveCursus(savedCursus, detectedCursus),
    [savedCursus, detectedCursus]
  );

  const semesters = useMemo(
    () => getSemesters(activeSelection.year),
    [activeSelection.year]
  );

  const handleSemesterChange = (nextSem: string) => {
    const nextMajors = getMajors(activeSelection.year, nextSem);
    const nextMajor = nextMajors.includes(activeSelection.major)
      ? activeSelection.major
      : (nextMajors.find(
          (m) =>
            m.includes(activeSelection.major) ||
            activeSelection.major.includes(m)
        ) ??
          nextMajors[0] ??
          "");
    const next: StructureSelection = {
      year: activeSelection.year,
      semester: nextSem,
      major: nextMajor,
    };
    saveCursus(next);
    setOverrides({});
    setDrafts({});
  };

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
          teachers.some(
            (t) => typeof t === "string" && t.toLowerCase().includes(q)
          )
        );
      });
  }, [notations, searchQuery]);

  const hasOverrides = Object.keys(overrides).length > 0;

  return (
    <AppShell title="Notes & Moyenne" isRefreshing={isRevalidating}>
      <div className="space-y-5">
        {error && (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-3 rounded-xl border border-[#e70021]/30 bg-[var(--status-danger-soft)] p-4 text-sm text-[var(--status-danger)] sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setRetryTick((t) => t + 1)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg bg-[#e70021] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b4001a] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Réessayer
            </button>
          </div>
        )}

        {/* Summary Command Banner & Simulator Toggle */}
        <section
          aria-label="Résumé du semestre"
          className="surface-card space-y-4 rounded-2xl p-4 sm:p-5"
        >
          {/* Row 1: Active Cursus Link */}
          <Link
            href="/profil"
            className="flex w-full flex-wrap items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-center text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          >
            <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[#3a8fb7] dark:text-[#80b8d3]" />
            <span className="mono-num">
              {activeSelection.year} · {activeSelection.semester} ·{" "}
              {activeSelection.major}
            </span>
            <span className="font-semibold text-[#3a8fb7] dark:text-[#80b8d3]">
              · Modifier
            </span>
          </Link>

          {/* Row 2: Equal-size Moyenne & Crédits ECTS validés */}
          <div className="grid w-full grid-cols-2 items-stretch gap-3 sm:gap-4">
            <div className="flex h-full min-w-0 flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 sm:p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--text-secondary)]">
                Moyenne du semestre
              </p>
              <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
                <span className="mono-num text-2xl font-bold leading-none text-[var(--text-primary)] sm:text-[32px]">
                  {result.stats.moyenne !== null
                    ? result.stats.moyenne.toFixed(2)
                    : "—"}
                </span>
                <span className="mono-num text-xs text-[var(--text-secondary)] sm:text-sm">
                  / 20
                </span>
                {isSimulatorMode && result.delta !== undefined && (
                  <span
                    className={`mono-num rounded-md px-2 py-0.5 text-xs font-bold ${
                      result.delta >= 0
                        ? "bg-[var(--status-success-soft)] text-[var(--status-success)]"
                        : "bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
                    }`}
                  >
                    {result.delta >= 0 ? "+" : ""}
                    {result.delta.toFixed(2)} pts
                  </span>
                )}
              </div>
            </div>

            <EctsSegmentedBar
              ues={result.ues}
              ects={result.stats.ects}
              totalEcts={result.stats.totalEcts}
              surface="default"
              className="flex h-full min-w-0 flex-col justify-between p-3 sm:p-4"
            />
          </div>

          {/* Row 3: Semester Selector & Action Buttons aligned flush with Row 1 & Row 2 */}
          <div
            className={`grid w-full gap-2 sm:gap-4 ${
              isSimulatorMode && hasOverrides
                ? "grid-cols-3 sm:grid-cols-4"
                : "grid-cols-3"
            }`}
          >
            <select
              id="select-semester"
              aria-label="Semestre"
              value={activeSelection.semester}
              onChange={(e) => handleSemesterChange(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-center text-xs font-semibold whitespace-nowrap text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] focus:border-[#3a8fb7] focus:outline-none sm:px-4 sm:text-sm dark:focus:border-[#80b8d3] cursor-pointer"
            >
              {semesters.map((s) => (
                <option key={s} value={s}>
                  Sem. {s}
                </option>
              ))}
            </select>

            <button
              type="button"
              role="switch"
              aria-checked={showRattrapages}
              onClick={() => setShowRattrapages((prev) => !prev)}
              className={`flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition-colors sm:gap-2 sm:px-4 sm:text-sm cursor-pointer ${
                showRattrapages
                  ? "border-[#f5b038] bg-[#f5b038] text-[#0b0e18] hover:bg-[#f5b038]/90"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              }`}
            >
              <RefreshCw className="h-4 w-4 shrink-0" />
              <span>Rattrapages</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={isSimulatorMode}
              onClick={() => setIsSimulatorMode((prev) => !prev)}
              className={`flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition-colors sm:gap-2 sm:px-4 sm:text-sm cursor-pointer ${
                isSimulatorMode
                  ? "border-[#e70021] bg-[#e70021] text-white hover:bg-[#b4001a]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" />
              <span>
                <span className="hidden sm:inline">Mode </span>Simulateur
              </span>
            </button>

            {isSimulatorMode && hasOverrides && (
              <button
                type="button"
                onClick={() => {
                  setOverrides({});
                  setDrafts({});
                }}
                className="col-span-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] sm:col-span-1 sm:text-sm cursor-pointer"
              >
                <RotateCcw className="h-4 w-4 shrink-0" />
                <span>Réinitialiser</span>
              </button>
            )}
          </div>
        </section>

        {isSimulatorMode && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#3a8fb7]/35 bg-[var(--isen-sky-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
            <span>
              <strong className="font-semibold">Simulateur actif :</strong>{" "}
              modifiez ou complétez les notes ci-dessous pour projeter votre
              moyenne et vos ECTS en temps réel sans altérer vos résultats.
            </span>
          </div>
        )}

        {/* View Tabs */}
        <div
          role="tablist"
          aria-label="Affichage des notes"
          className="surface-card grid w-full grid-cols-2 gap-1 rounded-xl p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "maquette"}
            onClick={() => setActiveTab("maquette")}
            className={`flex min-h-[44px] w-full items-center justify-center rounded-lg px-3 text-center text-xs font-semibold transition-colors sm:px-4 sm:text-sm cursor-pointer ${
              activeTab === "maquette"
                ? "bg-[#1e2042] text-white dark:bg-[#e70021]"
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
            className={`flex min-h-[44px] w-full items-center justify-center rounded-lg px-3 text-center text-xs font-semibold transition-colors sm:px-4 sm:text-sm cursor-pointer ${
              activeTab === "all"
                ? "bg-[#1e2042] text-white dark:bg-[#e70021]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Toutes les notes ({notations.length})
          </button>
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
              <div className="surface-card rounded-2xl p-8 text-center text-sm text-[var(--text-secondary)]">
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
                className="surface-card rounded-2xl p-5"
              >
                <div className="mb-3.5 flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-[#3a8fb7] dark:text-[#80b8d3]" />
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Notes hors maquette ({result.outsideStructure.length})
                  </h3>
                </div>
                <div className="space-y-2.5">
                  {result.outsideStructure.map((item, idx) => (
                    <div
                      key={`${item.code}-${idx}`}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5"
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
                        <div className="shrink-0 text-right">
                          <span className="mono-num text-lg font-bold text-[var(--text-primary)]">
                            {item.note.toFixed(2)}
                          </span>
                          <span className="mono-num text-xs text-[var(--text-muted)]">
                            {" "}
                            /20
                          </span>
                        </div>
                      </div>
                      {item.classStats && (
                        <ClassRangeBar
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
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une note, un code, un enseignant..."
                aria-label="Rechercher dans toutes les notes"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 pr-4 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#3a8fb7] focus:outline-none dark:focus:border-[#80b8d3]"
              />
            </div>

            {sortedFilteredNotations.length === 0 ? (
              <div className="surface-card rounded-2xl p-8 text-center text-sm text-[var(--text-secondary)]">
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
                    ? n.teachers.filter(
                        (t): t is string =>
                          typeof t === "string" && t.trim().length > 0
                      )
                    : [];

                  return (
                    <div
                      key={`${code}-${n.date ?? ""}-${idx}`}
                      className="surface-card rounded-2xl p-4"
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
                          <span className="mono-num text-lg font-bold text-[var(--text-primary)]">
                            {val !== null ? val.toFixed(2) : n.note || "—"}
                          </span>
                          <span className="mono-num text-xs text-[var(--text-muted)]">
                            {" "}
                            /20
                          </span>
                          {classAvg !== null && (
                            <p className="mono-num text-xs text-[var(--text-secondary)]">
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
