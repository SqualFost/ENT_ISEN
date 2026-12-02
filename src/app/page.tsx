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
import { useAuth } from "@/context/AuthContext";
import {
  CACHE_TTL,
  IsenApiError,
  fetchWithCache,
  getCacheKey,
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
  type CourseColorKey,
} from "@/lib/agenda-parser";
import {
  autoDetectCursus,
  computeGrades,
  parseGradeValue,
  stripYearPrefix,
} from "@/lib/grades-engine";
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

function getCurrentWeekBounds(): { startMs: number; endMs: number } {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = monday.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  monday.setDate(monday.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  return { startMs: monday.getTime(), endMs: sunday.getTime() };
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

const COURSE_BADGE_STYLES: Record<CourseColorKey, string> = {
  cm: "bg-[#26264c]/10 text-[#26264c] dark:bg-[#80b8d3]/15 dark:text-[#80b8d3]",
  td: "bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
  tp: "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  exam: "bg-[#e70021]/12 text-[#e70021] dark:bg-[#ff3b52]/15 dark:text-[#ff3b52]",
  projet: "bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
  autre: "bg-slate-500/12 text-slate-700 dark:bg-slate-400/15 dark:text-slate-300",
};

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
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;

    let cancelled = false;
    const load = async () => {
      setIsFetching(true);
      setError(null);
      const { startMs, endMs } = getCurrentWeekBounds();
      try {
        const results = await Promise.allSettled([
          fetchWithCache(
            getCacheKey("personal_info"),
            CACHE_TTL.PERSONAL_INFO,
            () => isenApi.getPersonalInformations(token)
          ),
          fetchWithCache(
            getCacheKey(`agenda_${startMs}_${endMs}`),
            CACHE_TTL.AGENDA,
            () => isenApi.getAgenda(token, startMs, endMs)
          ),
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
          fetchWithCache(
            getCacheKey("absences"),
            CACHE_TTL.ABSENCES,
            () => isenApi.getAbsences(token)
          ),
        ]);

        const [personalRes, agendaRes, notationsRes, classRes, absencesRes] =
          results;

        const rejected = results
          .filter((r): r is PromiseRejectedResult => r.status === "rejected")
          .map((r) => r.reason);

        const anyFulfilled = results.some((r) => r.status === "fulfilled");
        const hasUnauthorized = rejected.some(
          (err) =>
            err instanceof IsenApiError &&
            (err.code === "UNAUTHORIZED" || err.status === 401)
        );

        if (hasUnauthorized || !anyFulfilled) {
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
          setFetchedData({
            personalInfo:
              personalRes.status === "fulfilled" ? personalRes.value.data : null,
            agenda: agendaRes.status === "fulfilled" ? agendaRes.value.data : [],
            notations:
              notationsRes.status === "fulfilled" ? notationsRes.value.data : [],
            classNotations:
              classRes.status === "fulfilled" ? classRes.value.data : [],
            absences:
              absencesRes.status === "fulfilled" ? absencesRes.value.data : [],
          });
          if (rejected.length > 0) {
            setError(
              "Certaines données WebAurion n'ont pas pu être récupérées (délai dépassé ou erreur temporaire)."
            );
          }
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled) {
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

  const currentOrNext = useMemo(
    () => getCurrentOrNextCourse(data.agenda),
    [data.agenda]
  );

  const todayCourses = useMemo(() => {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const grouped = groupEventsByDay(data.agenda);
    return grouped[todayKey] ?? [];
  }, [data.agenda]);

  const detectedCursus = useMemo(
    () => autoDetectCursus(data.notations),
    [data.notations]
  );

  const gradeResult = useMemo(() => {
    if (!detectedCursus) return null;
    const structure = getStructure(
      detectedCursus.year,
      detectedCursus.semester,
      detectedCursus.major
    );
    if (structure.length === 0) return null;
    return computeGrades(structure, {
      notations: data.notations,
      classNotations: data.classNotations,
      showRattrapages: false,
      semesterFilter: detectedCursus.semester,
    });
  }, [detectedCursus, data.notations, data.classNotations]);

  const absenceStats = useMemo(() => {
    let totalMinutes = 0;
    let unjustified = 0;
    for (const abs of data.absences) {
      totalMinutes += parseDurationMinutes(abs.duration);
      if (!isAbsenceJustified(abs.reason)) {
        unjustified += 1;
      }
    }
    return {
      total: data.absences.length,
      durationLabel: formatTotalMinutes(totalMinutes),
      unjustified,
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
      .filter((item): item is { notation: Notation; value: number; dateMs: number } =>
        item.value !== null
      )
      .sort((a, b) => b.dateMs - a.dateMs)
      .slice(0, 4)
      .map((item) => {
        const code =
          typeof item.notation.code === "string"
            ? item.notation.code.trim()
            : "";
        return {
          ...item,
          classAvg:
            (code
              ? classAvgMap.get(code) ?? classAvgMap.get(stripYearPrefix(code))
              : undefined) ?? null,
        };
      });
  }, [data.notations, data.classNotations]);

  const firstName = data.personalInfo?.firstName?.trim();

  return (
    <AppShell title="Accueil">
      <div className="space-y-6">
        {/* Greeting Banner */}
        <section className="relative overflow-hidden rounded-2xl bg-[#26264c] px-5 py-6 text-white shadow-md dark:bg-[#14162b] sm:px-6">
          <div className="relative z-10 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                {firstName ? `Bonjour ${firstName}` : "Bonjour"}
              </h2>
              <p className="mt-1 text-sm text-[#80b8d3]">{todayFormatted}</p>
            </div>
            {detectedCursus && (
              <div className="mt-2 inline-flex w-fit items-center gap-2 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-white/90 sm:mt-0">
                <GraduationCap className="h-4 w-4 text-[#80b8d3]" />
                <span>
                  {detectedCursus.year} · {detectedCursus.semester} ·{" "}
                  {detectedCursus.major}
                </span>
              </div>
            )}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#e70021]/20 blur-2xl"
          />
        </section>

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

        {/* Current / Next Course Card */}
        <section aria-label="Cours en cours ou à venir">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              {currentOrNext.status === "current"
                ? "Cours en cours"
                : "Prochain cours"}
            </h3>
            <Link
              href="/agenda"
              className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-[#e70021] hover:underline dark:text-[#ff3b52]"
            >
              <span>Voir l&apos;agenda</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isFetching && !fetchedData && !isDemo ? (
            <div className="h-28 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
          ) : currentOrNext.event ? (
            <button
              type="button"
              onClick={() => setSelectedEventId(currentOrNext.event!.id)}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left shadow-xs transition-all hover:border-[#26264c]/40 hover:shadow-md dark:hover:border-[#80b8d3]/40 cursor-pointer"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      currentOrNext.status === "current"
                        ? "bg-[#e70021] text-white"
                        : "bg-[#26264c] text-white dark:bg-[#80b8d3] dark:text-[#0f1120]"
                    }`}
                  >
                    {currentOrNext.status === "current"
                      ? "En cours"
                      : "À venir"}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-lg px-2 py-1 text-xs font-semibold ${
                      COURSE_BADGE_STYLES[currentOrNext.event.colorKey]
                    }`}
                  >
                    {currentOrNext.event.type}
                  </span>
                </div>
                <span className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {currentOrNext.event.startTime} – {currentOrNext.event.endTime}
                </span>
              </div>

              <p className="mt-2.5 font-display text-lg font-bold text-[var(--text-primary)]">
                {currentOrNext.event.courseName}
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                {currentOrNext.event.room && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" />
                    {currentOrNext.event.room}
                  </span>
                )}
                {currentOrNext.event.teacher && (
                  <span className="inline-flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5" />
                    {currentOrNext.event.teacher}
                  </span>
                )}
              </div>
            </button>
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-center text-sm text-[var(--text-secondary)]">
              Aucun cours à venir cette semaine.
            </div>
          )}
        </section>

        {/* Quick KPIs */}
        <section
          aria-label="Indicateurs clés"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {/* Moyenne & ECTS */}
          <Link
            href="/notes"
            className="group flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs transition-all hover:border-[#26264c]/40 hover:shadow-md dark:hover:border-[#80b8d3]/40"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Moyenne &amp; ECTS
              </span>
              <GraduationCap className="h-5 w-5 text-[#26264c] dark:text-[#80b8d3]" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold tabular-nums text-[var(--text-primary)]">
                {gradeResult?.stats.moyenne !== null &&
                gradeResult?.stats.moyenne !== undefined
                  ? gradeResult.stats.moyenne.toFixed(2)
                  : "—"}
              </span>
              <span className="text-sm text-[var(--text-secondary)]">/ 20</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span className="tabular-nums">
                {gradeResult
                  ? `${gradeResult.stats.ects} / ${gradeResult.stats.totalEcts} ECTS validés`
                  : "Cursus non détecté"}
              </span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>

          {/* Absences */}
          <Link
            href="/absences"
            className="group flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs transition-all hover:border-[#26264c]/40 hover:shadow-md dark:hover:border-[#80b8d3]/40"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Absences
              </span>
              <Clock className="h-5 w-5 text-[#e70021] dark:text-[#ff3b52]" />
            </div>
            <div className="mt-3 flex items-baseline gap-2.5">
              <span className="font-display text-3xl font-bold tabular-nums text-[var(--text-primary)]">
                {absenceStats.total}
              </span>
              <span className="text-sm font-medium tabular-nums text-[var(--text-secondary)]">
                ({absenceStats.durationLabel})
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span
                className={
                  absenceStats.unjustified > 0
                    ? "font-semibold text-[#dc3545] dark:text-[#ff5c6c]"
                    : "text-[#1f8f4e] dark:text-[#34c774]"
                }
              >
                {absenceStats.unjustified > 0
                  ? `${absenceStats.unjustified} injustifiée${absenceStats.unjustified > 1 ? "s" : ""}`
                  : "Toutes justifiées"}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>

          {/* Dernières notes */}
          <Link
            href="/notes"
            className="group flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs transition-all hover:border-[#26264c]/40 hover:shadow-md sm:col-span-2 lg:col-span-1 dark:hover:border-[#80b8d3]/40"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Dernières notes
              </span>
              <BookOpen className="h-5 w-5 text-[#80b8d3]" />
            </div>
            {recentGrades.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {recentGrades.map((item, idx) => (
                  <li
                    key={`${item.notation.code}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {item.notation.name}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-[var(--text-primary)]">
                      {item.value.toFixed(2)}
                      {item.classAvg !== null && (
                        <span className="ml-1.5 font-normal text-[var(--text-secondary)]">
                          (cl. {item.classAvg.toFixed(1)})
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                Aucune note récente.
              </p>
            )}
          </Link>
        </section>

        {/* Today's Schedule Preview */}
        <section aria-label="Programme du jour">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Aujourd&apos;hui
            </h3>
            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
              {todayCourses.length} cours
            </span>
          </div>

          {todayCourses.length > 0 ? (
            <div className="space-y-2.5">
              {todayCourses.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEventId(ev.id)}
                  className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-left transition-colors hover:border-[#26264c]/40 dark:hover:border-[#80b8d3]/40 cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="shrink-0 text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                      <div>{ev.startTime}</div>
                      <div>{ev.endTime}</div>
                    </div>
                    <div className="h-8 w-0.5 shrink-0 rounded-full bg-[var(--border-subtle)]" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {ev.courseName}
                      </p>
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        {[ev.room, ev.teacher].filter(Boolean).join(" · ") ||
                          "Détails"}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold ${
                      COURSE_BADGE_STYLES[ev.colorKey]
                    }`}
                  >
                    {ev.type}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-secondary)]">
              <Calendar className="h-4 w-4" />
              <span>Aucun cours prévu aujourd&apos;hui.</span>
            </div>
          )}
        </section>
      </div>

      <EventDetailModal
        eventId={selectedEventId}
        onClose={() => setSelectedEventId(null)}
      />
    </AppShell>
  );
}
