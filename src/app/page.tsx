"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  Calendar,
  Clock,
  GraduationCap,
  MapPin,
  ArrowRight,
  AlertCircle,
  BookOpen,
  User,
  RefreshCw,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EventDetailModal } from "@/components/agenda/EventDetailModal";
import {
  COURSE_TYPE_STYLES,
  CourseTypeBadge,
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
import {
  DEMO_ABSENCES,
  DEMO_CLASS_NOTATIONS,
  DEMO_NOTATIONS,
  DEMO_PERSONAL_INFORMATIONS,
  getDemoAgenda,
} from "@/lib/demo-data";
import {
  getCurrentOrNextCourse,
  groupEventsByDay,
  type ParsedScheduleEvent,
} from "@/lib/agenda-parser";
import {
  autoDetectCursus,
  computeGrades,
  parseGradeValue,
  stripYearPrefix,
} from "@/lib/grades-engine";
import { useSavedCursus } from "@/lib/cursus-storage";
import { getStructure } from "@/data/structures_notes";
import type {
  Absence,
  ClassNotation,
  Notation,
  PersonalInformations,
  ScheduleEvent,
} from "@/types/isen";

interface DashboardData {
  personalInfo: PersonalInformations | null;
  agenda: ScheduleEvent[];
  notations: Notation[];
  classNotations: ClassNotation[];
  absences: Absence[];
}

const MINI_CAL_DAYS = ["L", "M", "M", "J", "V", "S"];

function getCurrentWeekBounds(): {
  monday: Date;
  startMs: number;
  endMs: number;
  days: Date[];
} {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = monday.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  monday.setDate(monday.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const days = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });

  return { monday, startMs: monday.getTime(), endMs: sunday.getTime(), days };
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseFrenchDateMs(dateStr: unknown): number {
  if (typeof dateStr !== "string") return 0;
  const m = dateStr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return 0;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
}

function parseDurationMinutes(duration: unknown): number {
  if (typeof duration !== "string") return 0;
  const m = duration.trim().match(/^(\d+)\s*[:hH]\s*(\d{1,2})$/);
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

function formatTotalMinutes(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h${String(m).padStart(2, "0")}`;
}

function isAbsenceJustified(reason: unknown): boolean {
  if (typeof reason !== "string") return false;
  const lower = reason.trim().toLowerCase();
  if (!lower) return false;
  if (
    lower.includes("non justifi") ||
    lower.includes("non-justifi") ||
    lower.includes("injustifi") ||
    lower.includes("unexcused")
  ) {
    return false;
  }
  return true;
}

export default function DashboardPage() {
  const {
    token,
    isDemo,
    isAuthenticated,
    isLoading,
    lastUpdated,
    handleAuthError,
  } = useAuth();

  const [fetchedData, setFetchedData] = useState<DashboardData | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;

    let cancelled = false;
    const load = async () => {
      const { startMs, endMs } = getCurrentWeekBounds();
      const personalKey = getCacheKey("personal_info");
      const agendaKey = getCacheKey(`agenda_${startMs}_${endMs}`);
      const notationsKey = getCacheKey("notations");
      const classKey = getCacheKey("class_notations");
      const absencesKey = getCacheKey("absences");

      const cachedPersonal =
        getCachedEntry<DashboardData["personalInfo"]>(personalKey);
      const cachedAgenda = getCachedEntry<DashboardData["agenda"]>(agendaKey);
      const cachedNotations =
        getCachedEntry<DashboardData["notations"]>(notationsKey);
      const cachedClass =
        getCachedEntry<DashboardData["classNotations"]>(classKey);
      const cachedAbsences =
        getCachedEntry<DashboardData["absences"]>(absencesKey);

      const hasAnyCache = Boolean(
        cachedPersonal ||
          cachedAgenda ||
          cachedNotations ||
          cachedClass ||
          cachedAbsences
      );

      if (hasAnyCache) {
        setFetchedData({
          personalInfo: cachedPersonal?.data ?? null,
          agenda: cachedAgenda?.data ?? [],
          notations: cachedNotations?.data ?? [],
          classNotations: cachedClass?.data ?? [],
          absences: cachedAbsences?.data ?? [],
        });
        setIsFetching(false);
      } else {
        setIsFetching(true);
      }
      setIsRevalidating(false);
      setError(null);

      const emptyData: DashboardData = {
        personalInfo: null,
        agenda: [],
        notations: [],
        classNotations: [],
        absences: [],
      };
      const bgPromises: Promise<void>[] = [];

      const onBgError = (err: unknown) => {
        if (!cancelled) {
          handleAuthError(err);
        }
      };

      try {
        const results = await Promise.allSettled([
          fetchWithSWR(
            personalKey,
            CACHE_TTL.PERSONAL_INFO,
            () => isenApi.getPersonalInformations(token),
            {
              onRevalidate: ({ data, changed }) => {
                if (!cancelled && changed) {
                  setFetchedData((prev) => ({
                    ...(prev ?? emptyData),
                    personalInfo: data,
                  }));
                }
              },
              onRevalidateError: onBgError,
            }
          ),
          fetchWithSWR(
            agendaKey,
            CACHE_TTL.AGENDA,
            () => isenApi.getAgenda(token, startMs, endMs),
            {
              onRevalidate: ({ data, changed }) => {
                if (!cancelled && changed) {
                  setFetchedData((prev) => ({
                    ...(prev ?? emptyData),
                    agenda: data,
                  }));
                }
              },
              onRevalidateError: onBgError,
            }
          ),
          fetchWithSWR(
            notationsKey,
            CACHE_TTL.NOTATIONS,
            () => isenApi.getNotations(token),
            {
              onRevalidate: ({ data, changed }) => {
                if (!cancelled && changed) {
                  setFetchedData((prev) => ({
                    ...(prev ?? emptyData),
                    notations: data,
                  }));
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
                  setFetchedData((prev) => ({
                    ...(prev ?? emptyData),
                    classNotations: data,
                  }));
                }
              },
              onRevalidateError: onBgError,
            }
          ),
          fetchWithSWR(
            absencesKey,
            CACHE_TTL.ABSENCES,
            () => isenApi.getAbsences(token),
            {
              onRevalidate: ({ data, changed }) => {
                if (!cancelled && changed) {
                  setFetchedData((prev) => ({
                    ...(prev ?? emptyData),
                    absences: data,
                  }));
                }
              },
              onRevalidateError: onBgError,
            }
          ),
        ]);

        const [personalRes, agendaRes, notationsRes, classRes, absencesRes] =
          results;

        for (const res of results) {
          if (
            res.status === "fulfilled" &&
            res.value.isRevalidating &&
            res.value.revalidationPromise
          ) {
            bgPromises.push(res.value.revalidationPromise);
          }
        }

        const rejected = results
          .filter((r): r is PromiseRejectedResult => r.status === "rejected")
          .map((r) => r.reason);

        const anyFulfilled = results.some((r) => r.status === "fulfilled");
        const hasUnauthorized = rejected.some(
          (err) =>
            err instanceof IsenApiError &&
            (err.code === "UNAUTHORIZED" || err.status === 401)
        );

        if (hasUnauthorized || (!anyFulfilled && !hasAnyCache)) {
          for (const err of rejected) {
            if (handleAuthError(err)) return;
          }
          if (!cancelled && rejected.length > 0) {
            const firstErr = rejected[0];
            setError(
              firstErr instanceof IsenApiError
                ? firstErr.message
                : "Impossible de charger les données du tableau de bord."
            );
          }
          return;
        }

        if (!cancelled) {
          setFetchedData((prev) => ({
            personalInfo:
              personalRes.status === "fulfilled"
                ? personalRes.value.data
                : (prev?.personalInfo ?? null),
            agenda:
              agendaRes.status === "fulfilled"
                ? agendaRes.value.data
                : (prev?.agenda ?? []),
            notations:
              notationsRes.status === "fulfilled"
                ? notationsRes.value.data
                : (prev?.notations ?? []),
            classNotations:
              classRes.status === "fulfilled"
                ? classRes.value.data
                : (prev?.classNotations ?? []),
            absences:
              absencesRes.status === "fulfilled"
                ? absencesRes.value.data
                : (prev?.absences ?? []),
          }));
          if (rejected.length > 0 && !hasAnyCache) {
            setError(
              "Certaines données WebAurion n'ont pas pu être récupérées (délai dépassé ou erreur temporaire)."
            );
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
              : "Impossible de charger les données du tableau de bord."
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
    lastUpdated.agenda,
    lastUpdated.notations,
    lastUpdated.classNotations,
    lastUpdated.absences,
    lastUpdated.personalInfo,
    retryTick,
    handleAuthError,
  ]);

  const data: DashboardData = useMemo(() => {
    if (isDemo) {
      return {
        personalInfo: DEMO_PERSONAL_INFORMATIONS,
        agenda: getDemoAgenda(),
        notations: DEMO_NOTATIONS,
        classNotations: DEMO_CLASS_NOTATIONS,
        absences: DEMO_ABSENCES,
      };
    }
    return (
      fetchedData ?? {
        personalInfo: null,
        agenda: [],
        notations: [],
        classNotations: [],
        absences: [],
      }
    );
  }, [isDemo, fetchedData]);

  const todayFormatted = useMemo(() => {
    const raw = format(new Date(), "EEEE d MMMM yyyy", { locale: fr });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, []);

  const currentWeek = useMemo(() => getCurrentWeekBounds(), []);
  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const currentOrNext = useMemo(
    () => getCurrentOrNextCourse(data.agenda),
    [data.agenda]
  );

  const courseProgressPct = useMemo(() => {
    if (currentOrNext.status !== "current" || !currentOrNext.event) return null;
    const startMs = currentOrNext.event.start.getTime();
    const endMs = currentOrNext.event.end.getTime();
    const total = endMs - startMs;
    if (total <= 0) return null;
    const elapsed = nowMs - startMs;
    return Math.max(4, Math.min(100, Math.round((elapsed / total) * 100)));
  }, [currentOrNext, nowMs]);

  const groupedByDay = useMemo(
    () => groupEventsByDay(data.agenda),
    [data.agenda]
  );

  const selectedEvent = useMemo<ParsedScheduleEvent | null>(() => {
    if (!selectedEventId) return null;
    for (const list of Object.values(groupedByDay)) {
      const match = list.find((ev) => ev.id === selectedEventId);
      if (match) return match;
    }
    return null;
  }, [groupedByDay, selectedEventId]);

  const todayCourses = useMemo(
    () => groupedByDay[todayKey] ?? [],
    [groupedByDay, todayKey]
  );

  const savedCursus = useSavedCursus();

  const detectedCursus = useMemo(
    () => autoDetectCursus(data.notations),
    [data.notations]
  );

  const activeCursus = useMemo(
    () => savedCursus ?? detectedCursus,
    [savedCursus, detectedCursus]
  );

  const gradeResult = useMemo(() => {
    if (!activeCursus) return null;
    const structure = getStructure(
      activeCursus.year,
      activeCursus.semester,
      activeCursus.major
    );
    if (structure.length === 0) return null;
    return computeGrades(structure, {
      notations: data.notations,
      classNotations: data.classNotations,
      showRattrapages: false,
      semesterFilter: activeCursus.semester,
    });
  }, [activeCursus, data.notations, data.classNotations]);

  const absenceStats = useMemo(() => {
    let totalMinutes = 0;
    let unjustified = 0;
    let justified = 0;
    for (const abs of data.absences) {
      totalMinutes += parseDurationMinutes(abs.duration);
      if (!isAbsenceJustified(abs.reason)) {
        unjustified += 1;
      } else {
        justified += 1;
      }
    }
    const total = data.absences.length;
    const justifiedPct =
      total > 0 ? Math.round((justified / total) * 100) : 100;
    return {
      total,
      durationLabel: formatTotalMinutes(totalMinutes),
      unjustified,
      justified,
      justifiedPct,
    };
  }, [data.absences]);

  const recentGrades = useMemo(() => {
    const classAvgMap = new Map<string, number>();
    for (const cn of data.classNotations) {
      const avg = parseGradeValue(cn.average ?? cn.avg ?? cn.classAverage);
      if (avg !== null && cn.code) {
        classAvgMap.set(cn.code.trim(), avg);
        classAvgMap.set(stripYearPrefix(cn.code.trim()), avg);
      }
    }

    return data.notations
      .map((n) => ({
        notation: n,
        value: parseGradeValue(n.note),
        dateMs: parseFrenchDateMs(n.date),
      }))
      .filter(
        (item): item is { notation: Notation; value: number; dateMs: number } =>
          item.value !== null
      )
      .sort((a, b) => b.dateMs - a.dateMs)
      .slice(0, 5)
      .map((item) => {
        const code =
          typeof item.notation.code === "string"
            ? item.notation.code.trim()
            : "";
        const classAvg =
          (code
            ? classAvgMap.get(code) ?? classAvgMap.get(stripYearPrefix(code))
            : undefined) ?? null;
        return {
          ...item,
          classAvg,
          deltaVsClass: classAvg !== null ? item.value - classAvg : null,
        };
      });
  }, [data.notations, data.classNotations]);

  const firstName = data.personalInfo?.firstName?.trim();

  return (
    <AppShell title="Accueil" isRefreshing={isRevalidating}>
      <div className="space-y-6">
        {/* Editorial Greeting Header */}
        <section className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
              {todayFormatted}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-[28px]">
              {firstName ? `Bonjour ${firstName}` : "Bonjour"}
            </h2>
          </div>

          {activeCursus && (
            <Link
              href="/profil"
              className="inline-flex w-fit items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 shadow-xs transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
            >
              <GraduationCap className="h-4 w-4 shrink-0 text-[#3a8fb7] dark:text-[#80b8d3]" />
              <span className="mono-num text-xs font-semibold text-[var(--text-primary)]">
                {activeCursus.year} · {activeCursus.semester} ·{" "}
                {activeCursus.major}
              </span>
            </Link>
          )}
        </section>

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

        {/* ROW 1: Full-Width Current / Next Course */}
        <section aria-label="Cours en cours ou à venir">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              {currentOrNext.status === "current"
                ? "Cours en cours"
                : "Prochain cours"}
            </h3>
            <Link
              href="/agenda"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[#e70021] hover:underline dark:text-[#ff3b52]"
            >
              <span>Voir l&apos;agenda</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isFetching && !fetchedData && !isDemo ? (
            <div className="h-36 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
          ) : currentOrNext.event ? (
            <button
              type="button"
              onClick={() => setSelectedEventId(currentOrNext.event!.id)}
              className={`surface-card group flex w-full flex-col justify-between rounded-2xl border-l-4 ${
                COURSE_TYPE_STYLES[currentOrNext.event.colorKey].border
              } p-5 text-left transition-all hover:border-[var(--border-strong)] cursor-pointer`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`mono-num inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                      currentOrNext.status === "current"
                        ? "bg-[#e70021] text-white"
                        : "bg-[#26264c] text-white dark:bg-[#80b8d3] dark:text-[#0b0e18]"
                    }`}
                  >
                    {currentOrNext.status === "current" && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-white"
                      />
                    )}
                    {currentOrNext.status === "current"
                      ? "En cours"
                      : "À venir"}
                  </span>
                  <CourseTypeBadge
                    type={currentOrNext.event.type}
                    colorKey={currentOrNext.event.colorKey}
                  />
                </div>

                <span className="mono-num text-sm font-semibold text-[var(--text-primary)]">
                  {currentOrNext.event.startTime} –{" "}
                  {currentOrNext.event.endTime}
                </span>
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="font-display text-xl font-bold leading-snug text-[var(--text-primary)] transition-colors group-hover:text-[#e70021] dark:group-hover:text-[#ff3b52]">
                  {currentOrNext.event.courseName}
                </p>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[var(--text-secondary)]">
                  {currentOrNext.event.room && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      <MapPin className="h-3.5 w-3.5 text-[#e70021] dark:text-[#ff3b52]" />
                      {currentOrNext.event.room}
                    </span>
                  )}
                  {currentOrNext.event.teacher && (
                    <span className="inline-flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      {currentOrNext.event.teacher}
                    </span>
                  )}
                </div>
              </div>

              {courseProgressPct !== null && (
                <div className="mt-4 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-muted)]">
                      Progression de la séance
                    </span>
                    <span className="mono-num font-semibold text-[var(--text-primary)]">
                      {courseProgressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                    <div
                      className="h-full rounded-full bg-[#e70021] dark:bg-[#ff3b52]"
                      style={{ width: `${courseProgressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </button>
          ) : (
            <div className="surface-card flex flex-col items-center justify-center gap-2 rounded-2xl p-6 text-center text-sm text-[var(--text-secondary)]">
              <Calendar className="h-5 w-5 text-[var(--text-muted)]" />
              <span>Aucun cours à venir cette semaine.</span>
            </div>
          )}
        </section>

        {/* ROW 2: Moyenne & ECTS + Absences (2 equal columns) */}
        <section
          aria-label="Indicateurs clés"
          className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2"
        >
          {/* Moyenne & ECTS */}
          <Link
            href="/notes"
            className="surface-card group flex h-full flex-col justify-between rounded-2xl p-5 transition-colors hover:border-[var(--border-strong)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Moyenne &amp; ECTS
                </p>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="mono-num text-[34px] font-bold leading-none tracking-tight text-[var(--text-primary)]">
                    {gradeResult?.stats.moyenne !== null &&
                    gradeResult?.stats.moyenne !== undefined
                      ? gradeResult.stats.moyenne.toFixed(2)
                      : "—"}
                  </span>
                  <span className="mono-num text-sm text-[var(--text-secondary)]">
                    / 20
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 shrink-0 text-[#3a8fb7] dark:text-[#80b8d3]" />
                <ArrowRight className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" />
              </div>
            </div>

            <div className="mt-5">
              {gradeResult ? (
                <EctsSegmentedBar
                  ues={gradeResult.ues}
                  ects={gradeResult.stats.ects}
                  totalEcts={gradeResult.stats.totalEcts}
                  surface="default"
                />
              ) : (
                <p className="text-xs text-[var(--text-secondary)]">
                  Cursus non détecté — ouvrez Profil pour sélectionner votre
                  cursus.
                </p>
              )}
            </div>
          </Link>

          {/* Absences */}
          <Link
            href="/absences"
            className="surface-card group flex h-full flex-col justify-between rounded-2xl p-5 transition-colors hover:border-[var(--border-strong)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Absences
                </p>
                <div className="mt-2.5 flex items-baseline gap-2.5">
                  <span className="mono-num text-[34px] font-bold leading-none tracking-tight text-[var(--text-primary)]">
                    {absenceStats.total}
                  </span>
                  <span className="mono-num text-sm font-medium text-[var(--text-secondary)]">
                    ({absenceStats.durationLabel})
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-[#e70021] dark:text-[#ff3b52]" />
                <ArrowRight className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" />
              </div>
            </div>

            <div className="mt-5 space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
              <div className="flex items-center justify-between text-xs">
                <span
                  className={
                    absenceStats.unjustified > 0
                      ? "font-semibold text-[var(--status-danger)]"
                      : "font-medium text-[var(--status-success)]"
                  }
                >
                  {absenceStats.unjustified > 0
                    ? `${absenceStats.unjustified} injustifiée${absenceStats.unjustified > 1 ? "s" : ""}`
                    : "Toutes justifiées"}
                </span>
                <span className="mono-num text-[var(--text-secondary)]">
                  {absenceStats.justified} justifiée
                  {absenceStats.justified > 1 ? "s" : ""}
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--status-danger-soft)]">
                <div
                  className="h-full rounded-full bg-[var(--status-success)]"
                  style={{ width: `${absenceStats.justifiedPct}%` }}
                />
              </div>
            </div>
          </Link>
        </section>

        {/* ROW 3: Equal-Height Mini Calendrier + Dernières notes */}
        <section
          aria-label="Programme du jour et dernières notes"
          className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2"
        >
          {/* Mini Calendrier (Aujourd'hui) */}
          <div className="surface-card flex h-full flex-col overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <Calendar className="h-4 w-4 text-[#e70021] dark:text-[#ff3b52]" />
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Aujourd&apos;hui
                </h3>
                <span className="mono-num rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  {todayCourses.length} cours
                </span>
              </div>
              <Link
                href="/agenda"
                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#e70021] hover:underline dark:text-[#ff3b52]"
              >
                <span>Agenda</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* Compact Read-Only Week Strip */}
            <div className="grid grid-cols-6 gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 px-4 py-2.5">
              {currentWeek.days.map((dayDate, idx) => {
                const key = toDateKey(dayDate);
                const isToday = key === todayKey;
                const hasEvents = (groupedByDay[key]?.length ?? 0) > 0;
                return (
                  <div
                    key={key}
                    className={`flex flex-col items-center justify-center rounded-lg py-1.5 ${
                      isToday
                        ? "bg-[#1e2042] text-white dark:bg-[#e70021]"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    <span className="text-[10px] font-semibold uppercase">
                      {MINI_CAL_DAYS[idx]}
                    </span>
                    <span className="mono-num text-xs font-bold">
                      {dayDate.getDate()}
                    </span>
                    <span
                      className={`mt-0.5 h-1 w-1 rounded-full ${
                        hasEvents
                          ? isToday
                            ? "bg-[#80b8d3] dark:bg-white"
                            : "bg-[#3a8fb7] dark:bg-[#80b8d3]"
                          : "bg-transparent"
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            {todayCourses.length > 0 ? (
              <div className="flex-1 divide-y divide-[var(--border-subtle)]">
                {todayCourses.map((ev) => {
                  const st = COURSE_TYPE_STYLES[ev.colorKey];
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEventId(ev.id)}
                      className="flex min-h-[56px] w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="mono-num w-12 shrink-0 text-xs font-semibold text-[var(--text-secondary)]">
                          <div className="text-[var(--text-primary)]">
                            {ev.startTime}
                          </div>
                          <div>{ev.endTime}</div>
                        </div>
                        <div
                          aria-hidden="true"
                          className={`h-9 w-[3px] shrink-0 rounded-full ${st.rail}`}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
                            {ev.courseName}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                            {[ev.room, ev.teacher].filter(Boolean).join(" · ") ||
                              "Voir les détails"}
                          </p>
                        </div>
                      </div>
                      <CourseTypeBadge
                        type={ev.type}
                        colorKey={ev.colorKey}
                        className="shrink-0"
                      />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center gap-2 p-8 text-sm text-[var(--text-secondary)]">
                <Calendar className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Aucun cours prévu aujourd&apos;hui.</span>
              </div>
            )}
          </div>

          {/* Dernières notes (Equal-Height Box) */}
          <div className="surface-card flex h-full flex-col overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <BookOpen className="h-4 w-4 text-[#3a8fb7] dark:text-[#80b8d3]" />
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Dernières notes
                </h3>
              </div>
              <Link
                href="/notes"
                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#3a8fb7] hover:underline dark:text-[#80b8d3]"
              >
                <span>Voir les notes</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {recentGrades.length > 0 ? (
              <div className="flex flex-1 flex-col justify-between">
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {recentGrades.map((item, idx) => (
                    <li
                      key={`${item.notation.code}-${idx}`}
                      className="flex items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {item.notation.name}
                        </p>
                        {item.notation.date && (
                          <p className="mono-num mt-0.5 text-[11px] text-[var(--text-muted)]">
                            {item.notation.date}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.deltaVsClass !== null && (
                          <span
                            className={`mono-num rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              item.deltaVsClass >= 0
                                ? "bg-[var(--status-success-soft)] text-[var(--status-success)]"
                                : "bg-[var(--status-warning-soft)] text-[var(--status-warning)]"
                            }`}
                          >
                            {item.deltaVsClass >= 0 ? "+" : ""}
                            {item.deltaVsClass.toFixed(1)}
                          </span>
                        )}
                        <div className="text-right">
                          <span className="mono-num text-base font-bold text-[var(--text-primary)]">
                            {item.value.toFixed(2)}
                          </span>
                          <span className="mono-num text-xs text-[var(--text-muted)]">
                            {" "}
                            /20
                          </span>
                          {item.classAvg !== null && (
                            <p className="mono-num text-[11px] text-[var(--text-muted)]">
                              cl. {item.classAvg.toFixed(1)}
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-5 py-3">
                  <Link
                    href="/notes"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <span>Ouvrir le simulateur et toutes les UE</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--text-secondary)]">
                Aucune note récente.
              </div>
            )}
          </div>
        </section>
      </div>

      <EventDetailModal
        eventId={selectedEventId}
        referenceDate={selectedEvent?.start}
        fallbackEvent={selectedEvent}
        onClose={() => setSelectedEventId(null)}
      />
    </AppShell>
  );
}
