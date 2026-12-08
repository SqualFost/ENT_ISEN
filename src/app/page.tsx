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
  AlertCircle,
  RefreshCw,
  Search,
  Check,
  ChevronRight,
  BookOpen,
} from "lucide-react";
import { AppShell, useShellActions } from "@/components/layout/AppShell";
import { EventDetailModal } from "@/components/agenda/EventDetailModal";
import { UserAvatar } from "@/components/ui/BrandLogo";
import { useMediaQuery } from "@/lib/use-media-query";
import {
  COURSE_TYPE_STYLES,
  formatFrenchNumber,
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
  parseScheduleEvents,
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
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, "0")}`;
}

function formatDurationShort(start: Date, end: Date): string {
  const mins = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, "0")}`;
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

function DashboardContent({
  data,
  isFetching,
  error,
  onRetry,
  onSelectEvent,
}: {
  data: DashboardData;
  isFetching: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectEvent: (id: string) => void;
}) {
  const { openSearch, triggerRefresh, isRefreshing, lastSyncLabel } =
    useShellActions();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const todayFormatted = useMemo(() => {
    const raw = format(new Date(), "EEEE d MMMM yyyy", { locale: fr });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, []);

  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const currentOrNext = useMemo(
    () => getCurrentOrNextCourse(data.agenda),
    [data.agenda]
  );

  const courseTiming = useMemo(() => {
    if (currentOrNext.status !== "current" || !currentOrNext.event) return null;
    const startMs = currentOrNext.event.start.getTime();
    const endMs = currentOrNext.event.end.getTime();
    const total = endMs - startMs;
    if (total <= 0) return null;
    const elapsed = nowMs - startMs;
    const pct = Math.max(4, Math.min(100, Math.round((elapsed / total) * 100)));
    const remainingMin = Math.max(1, Math.round((endMs - nowMs) / 60_000));
    return { pct, remainingMin };
  }, [currentOrNext, nowMs]);

  const groupedByDay = useMemo(
    () => groupEventsByDay(data.agenda),
    [data.agenda]
  );

  const todayCourses = useMemo(
    () => groupedByDay[todayKey] ?? [],
    [groupedByDay, todayKey]
  );

  const laterTodayCourses = useMemo(() => {
    const heroId = currentOrNext.event?.id;
    return todayCourses.filter(
      (ev) => ev.id !== heroId && ev.end.getTime() > nowMs
    );
  }, [todayCourses, currentOrNext.event?.id, nowMs]);

  const upcomingWeekEvents = useMemo(() => {
    const parsed = parseScheduleEvents(data.agenda);
    return parsed
      .filter((ev) => toDateKey(ev.start) > todayKey)
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .slice(0, 4);
  }, [data.agenda, todayKey]);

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
    let unjustifiedMinutes = 0;
    let unjustified = 0;
    let justified = 0;
    for (const abs of data.absences) {
      const mins = parseDurationMinutes(abs.duration);
      totalMinutes += mins;
      if (!isAbsenceJustified(abs.reason)) {
        unjustified += 1;
        unjustifiedMinutes += mins;
      } else {
        justified += 1;
      }
    }
    return {
      total: data.absences.length,
      durationLabel: formatTotalMinutes(totalMinutes),
      unjustifiedDurationLabel: formatTotalMinutes(unjustifiedMinutes),
      unjustified,
      justified,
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
        };
      });
  }, [data.notations, data.classNotations]);

  const recentAbsences = useMemo(
    () =>
      [...data.absences]
        .sort((a, b) => parseFrenchDateMs(b.date) - parseFrenchDateMs(a.date))
        .slice(0, 2),
    [data.absences]
  );

  const firstName = data.personalInfo?.firstName?.trim();
  const heroEv = currentOrNext.event;

  return (
    <>
      {error && (
        <div
          role="alert"
          className="mb-4 flex flex-col items-start justify-between gap-3 rounded-[14px] bg-[var(--status-danger-soft)] p-4 text-[14px] text-[var(--status-danger)] sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-[10px] bg-[#E70021] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[var(--tint-hover)] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Réessayer
          </button>
        </div>
      )}

      {!isDesktop ? (
      /* ==================== MOBILE VIEW (< md) ==================== */
      <div className="flex flex-col gap-4">
        {/* Top Mobile Action Strip */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/profil"
            aria-label="Mon profil"
            className="flex min-w-0 items-center gap-2.5 rounded-full"
          >
            <UserAvatar size={44} />
            <div className="min-w-0">
              <div className="truncate text-[16px] font-semibold leading-tight text-[var(--text-primary)]">
                {firstName ? `Bonjour ${firstName}` : "Bonjour"}
              </div>
              <div className="truncate text-[12px] text-[var(--text-secondary)]">
                {todayFormatted}
              </div>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openSearch}
              aria-label="Rechercher un prof, une salle, un cours"
              className="flex h-[44px] w-[44px] items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
            >
              <Search className="h-[19px] w-[19px]" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={() => void triggerRefresh()}
              disabled={isRefreshing}
              aria-label="Actualiser les données"
              className="flex h-[44px] w-[44px] items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-[18px] w-[18px] ${isRefreshing ? "animate-spin" : ""}`}
                strokeWidth={1.8}
              />
            </button>
          </div>
        </div>

        {/* Hero Dark Card: Current / Next Course */}
        {isFetching && !heroEv ? (
          <div className="h-[240px] animate-pulse rounded-[20px] bg-[#15161A]/15 dark:bg-[#1C1C1E]" />
        ) : heroEv ? (
          <section
            aria-label={
              currentOrNext.status === "current"
                ? "Cours en cours"
                : "Prochain cours"
            }
            className="rounded-[20px] bg-[#15161A] p-[18px] pb-4 text-white dark:bg-[#1C1C1E] dark:ring-1 dark:ring-[#38383A]"
          >
            <div className="flex items-center gap-2 text-[15px] font-semibold">
              <span
                className={`h-2 w-2 rounded-full ${
                  currentOrNext.status === "current"
                    ? "animate-live bg-[#FF3347]"
                    : "bg-[#5AB4E5]"
                }`}
              />
              <span>
                {currentOrNext.status === "current"
                  ? "En cours"
                  : "Prochain cours"}
              </span>
              <span className="font-normal text-white/70">
                {currentOrNext.status === "current"
                  ? `jusqu'à ${heroEv.endTime}`
                  : `${format(heroEv.start, "EEE d", { locale: fr })} · ${heroEv.startTime}`}
              </span>
              <span className="ml-auto rounded-[6px] bg-white/14 px-2 py-[3px] text-[13px] font-semibold">
                {heroEv.type}
              </span>
            </div>

            <div className="mt-3.5 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13px] text-white/70">
                  {heroEv.room ? "Salle" : "Horaire"}
                </div>
                <div className="tabular-nums truncate text-[46px] font-bold leading-none tracking-[-0.03em]">
                  {heroEv.room || heroEv.startTime}
                </div>
              </div>
              <div className="shrink-0 pb-1 text-right text-[13px] leading-[1.4] text-white/70 tabular-nums">
                {heroEv.startTime} – {heroEv.endTime}
              </div>
            </div>

            <h1 className="mt-4 text-[20px] font-semibold leading-[1.25] text-white">
              {heroEv.courseName}
            </h1>
            {heroEv.teacher && (
              <p className="mt-0.5 text-[15px] text-white/70">
                {heroEv.teacher}
              </p>
            )}

            {courseTiming && (
              <>
                <div
                  role="img"
                  aria-label={`${courseTiming.pct} % du cours écoulé, fin dans ${courseTiming.remainingMin} minutes`}
                  className="mt-4 h-1 w-full overflow-hidden rounded-[2px] bg-white/18"
                >
                  <div
                    className="h-full rounded-[2px] bg-[#FF3347]"
                    style={{ width: `${courseTiming.pct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-[13px] text-white/70 tabular-nums">
                  <span>{heroEv.startTime}</span>
                  <span>fin dans {courseTiming.remainingMin} min</span>
                </div>
              </>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => onSelectEvent(heroEv.id)}
                className="flex h-[44px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-white text-[15px] font-semibold text-[#15161A] cursor-pointer"
              >
                <MapPin className="h-[17px] w-[17px]" strokeWidth={2.2} />
                <span>Détails</span>
              </button>
              <Link
                href="/agenda"
                className="flex h-[44px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-white/12 text-[15px] font-semibold text-white"
              >
                <Calendar className="h-[17px] w-[17px]" strokeWidth={2.2} />
                <span>Agenda</span>
              </Link>
            </div>
          </section>
        ) : (
          <section className="rounded-[20px] bg-[#15161A] p-5 text-white dark:bg-[#1C1C1E] dark:ring-1 dark:ring-[#38383A]">
            <p className="text-[13px] text-white/70">{todayFormatted}</p>
            <h1 className="mt-1 text-[22px] font-bold">
              {firstName ? `Bonjour ${firstName}` : "Bonjour"}
            </h1>
            <p className="mt-2 text-[15px] text-white/75">
              Aucun cours à venir cette semaine.
            </p>
            <Link
              href="/agenda"
              className="mt-4 inline-flex h-[42px] items-center gap-2 rounded-[12px] bg-white/14 px-4 text-[14px] font-semibold text-white"
            >
              <Calendar className="h-4 w-4" />
              <span>Voir l&apos;agenda</span>
            </Link>
          </section>
        )}

        {/* Quick Summary Pill Card (Moyenne & ECTS) */}
        <Link
          href="/notes"
          className="flex items-center gap-3 rounded-[16px] bg-[var(--bg-surface)] px-4 py-3 text-[var(--text-primary)]"
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-fill)] text-[var(--text-primary)]"
          >
            <GraduationCap className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="tabular-nums text-[16px] font-semibold">
              {gradeResult?.stats.moyenne !== null &&
              gradeResult?.stats.moyenne !== undefined
                ? `Moyenne ${formatFrenchNumber(gradeResult.stats.moyenne)}/20`
                : "Notes & Moyenne"}
            </div>
            <div className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)]">
              {gradeResult
                ? `${gradeResult.stats.ects} / ${gradeResult.stats.totalEcts} ECTS · ${activeCursus?.semester ?? ""}`
                : "Ouvrir le suivi des notes"}
            </div>
          </div>
          <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--text-tertiary)]" />
        </Link>

        {/* Activité Card (Grades + Absences) */}
        <section className="rounded-[16px] bg-[var(--bg-surface)]">
          <h2 className="px-4 pt-4 pb-1 text-[17px] font-bold text-[var(--text-primary)]">
            Activité
          </h2>

          {recentGrades.length === 0 && recentAbsences.length === 0 ? (
            <p className="px-4 py-6 text-[14px] text-[var(--text-secondary)]">
              Aucune activité récente.
            </p>
          ) : (
            <div>
              {recentAbsences.map((abs, idx) => {
                const justified = isAbsenceJustified(abs.reason);
                return (
                  <Link
                    key={`m-abs-${idx}`}
                    href="/absences"
                    className="flex items-center gap-3 px-4 py-2.5 text-[var(--text-primary)]"
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-fill)] ${
                        justified
                          ? "text-[var(--status-success)]"
                          : "text-[var(--tint-text)]"
                      }`}
                    >
                      {justified ? (
                        <Check className="h-[18px] w-[18px]" />
                      ) : (
                        <Clock className="h-[18px] w-[18px]" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[16px] font-medium">
                        {justified ? "Absence justifiée" : "Absence injustifiée"}
                      </div>
                      <div className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)]">
                        {[abs.course || abs.subject, abs.date]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end">
                      <span
                        className={`tabular-nums text-[16px] font-semibold ${
                          justified
                            ? "text-[var(--text-primary)]"
                            : "text-[var(--tint-text)]"
                        }`}
                      >
                        {abs.duration || "—"}
                      </span>
                    </div>
                  </Link>
                );
              })}

              {recentGrades.slice(0, 4).map((item, idx) => (
                <Link
                  key={`m-grade-${item.notation.code}-${idx}`}
                  href="/notes"
                  className="flex items-center gap-3 px-4 py-2.5 text-[var(--text-primary)]"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-fill)] text-[#3A38A8] dark:text-[#CBCAFF]"
                  >
                    <BookOpen className="h-[17px] w-[17px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[16px] font-medium">
                      {item.notation.name}
                    </div>
                    <div className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)]">
                      {[
                        item.notation.date,
                        item.classAvg !== null
                          ? `promo ${formatFrenchNumber(item.classAvg)}`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <span
                      className={`tabular-nums text-[16px] font-semibold ${
                        item.value >= 14
                          ? "text-[var(--status-success)]"
                          : item.value < 10
                            ? "text-[var(--tint-text)]"
                            : "text-[var(--text-primary)]"
                      }`}
                    >
                      {formatFrenchNumber(item.value)}
                    </span>
                    <span className="text-[12px] text-[var(--text-secondary)]">
                      /20
                    </span>
                  </div>
                </Link>
              ))}

              <Link
                href="/notes"
                className="flex h-[44px] items-center px-4 pb-1 text-[15px] font-semibold text-[var(--tint-text)]"
              >
                Tout voir
              </Link>
            </div>
          )}
        </section>

        {/* Plus tard aujourd'hui horizontal strip */}
        {laterTodayCourses.length > 0 && (
          <div className="flex flex-col gap-3">
            <h2 className="px-1 text-[17px] font-bold text-[var(--text-primary)]">
              Plus tard aujourd&apos;hui
            </h2>
            <div className="noscroll -mx-4 flex gap-2.5 overflow-x-auto px-4">
              {laterTodayCourses.map((ev) => {
                const st = COURSE_TYPE_STYLES[ev.colorKey];
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectEvent(ev.id)}
                    className="relative flex w-[196px] shrink-0 flex-col gap-1 overflow-hidden rounded-[16px] bg-[var(--bg-surface)] py-3.5 pr-3.5 pl-[18px] text-left cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-y-0 left-0 w-1 ${st.rail}`}
                    />
                    <span className="tabular-nums text-[14px] font-semibold text-[var(--text-primary)]">
                      {ev.startTime} – {ev.endTime}
                    </span>
                    <span className="line-clamp-2 text-[16px] font-semibold leading-[1.25] text-[var(--text-primary)]">
                      {ev.courseName}
                    </span>
                    <span className="truncate text-[13px] text-[var(--text-secondary)]">
                      {[ev.room, ev.type].filter(Boolean).join(", ")}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      ) : (
      /* ==================== DESKTOP VIEW (>= md) ==================== */
      <div>
        {/* Desktop Greeting Header */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[13px] text-[var(--text-secondary)]">
              {todayFormatted}
            </p>
            <h1 className="mt-1 text-[28px] font-bold tracking-[-0.01em] text-[var(--text-primary)]">
              {firstName ? `Bonjour ${firstName}` : "Bonjour"}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeCursus && (
              <Link
                href="/profil"
                className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                <GraduationCap className="h-4 w-4 text-[var(--text-secondary)]" />
                <span>
                  {activeCursus.year} · {activeCursus.semester}
                </span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => void triggerRefresh()}
              disabled={isRefreshing}
              aria-label="Actualiser les données"
              className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>{lastSyncLabel}</span>
            </button>
          </div>
        </header>

        {/* Natural-Language Editorial Summary Box */}
        <section
          aria-label="Résumé du jour"
          className="mt-5 rounded-[12px] bg-[var(--bg-elevated)] px-[22px] py-[18px]"
        >
          <p className="max-w-[60em] text-[19px] leading-[1.5] tracking-[-0.005em] text-[var(--text-primary)]">
            {heroEv ? (
              currentOrNext.status === "current" ? (
                <>
                  Cours en cours : <strong>{heroEv.courseName}</strong>
                  {heroEv.room ? ` en ${heroEv.room}` : ""} jusqu&apos;à{" "}
                  <strong className="tabular-nums">{heroEv.endTime}</strong>
                  {laterTodayCourses[0] ? (
                    <>
                      , puis {laterTodayCourses[0].courseName} à{" "}
                      <span className="tabular-nums">
                        {laterTodayCourses[0].startTime}
                      </span>
                    </>
                  ) : null}
                  .{" "}
                </>
              ) : (
                <>
                  Prochain cours à{" "}
                  <strong className="tabular-nums">{heroEv.startTime}</strong>
                  {heroEv.room ? ` en ${heroEv.room}` : ""} ({heroEv.courseName}
                  ).{" "}
                </>
              )
            ) : (
              <>Aucun cours prévu pour le reste de la semaine. </>
            )}
            {absenceStats.unjustified > 0 ? (
              <Link
                href="/absences"
                className="font-semibold text-[var(--tint-text)] hover:underline"
              >
                {absenceStats.unjustified} absence
                {absenceStats.unjustified > 1 ? "s" : ""} non justifiée
                {absenceStats.unjustified > 1 ? "s" : ""} (
                {absenceStats.unjustifiedDurationLabel})
              </Link>
            ) : (
              <span>Aucune absence injustifiée.</span>
            )}
          </p>

          <p className="mt-2 text-[14px] text-[var(--text-secondary)] tabular-nums">
            {gradeResult?.stats.moyenne !== null &&
            gradeResult?.stats.moyenne !== undefined ? (
              <>
                Moyenne du {activeCursus?.semester ?? "semestre"} :{" "}
                <Link
                  href="/notes"
                  className="font-semibold text-[var(--text-primary)] hover:underline"
                >
                  {formatFrenchNumber(gradeResult.stats.moyenne)}/20
                </Link>
                . Crédits : {gradeResult.stats.ects} ECTS sur{" "}
                {gradeResult.stats.totalEcts}.
              </>
            ) : (
              <>
                Consultez{" "}
                <Link
                  href="/notes"
                  className="font-medium text-[var(--tint-text)] hover:underline"
                >
                  vos notes et votre simulateur
                </Link>
                .
              </>
            )}
          </p>
        </section>

        {/* 3-Column Bento Grid: Aujourd'hui | Activité récente | À venir */}
        <div className="mt-6 grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
          {/* Card 1: Aujourd'hui */}
          <section className="overflow-hidden rounded-[12px] border border-[var(--border-desktop)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border-desktop)] px-4 py-3.5">
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Aujourd&apos;hui
              </h2>
              <Link
                href="/agenda"
                className="text-[13px] font-medium text-[#E70021] hover:underline dark:text-[#FF6B7A]"
              >
                Agenda
              </Link>
            </div>

            {todayCourses.length > 0 ? (
              <div>
                {todayCourses.map((ev, idx) => {
                  const st = COURSE_TYPE_STYLES[ev.colorKey];
                  const isLive =
                    currentOrNext.status === "current" &&
                    currentOrNext.event?.id === ev.id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelectEvent(ev.id)}
                      className={`flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer ${
                        idx > 0
                          ? "border-t border-[var(--border-desktop)]"
                          : ""
                      } ${isLive ? "bg-[var(--bg-elevated)]" : ""}`}
                    >
                      <div className="w-11 shrink-0 tabular-nums">
                        <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                          {ev.startTime}
                        </div>
                        <div className="text-[13px] text-[var(--text-secondary)]">
                          {ev.endTime}
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`w-[3px] shrink-0 rounded-[2px] ${st.rail}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                          {ev.courseName}
                        </div>
                        <div className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)]">
                          {[ev.room, ev.type, ev.teacher]
                            .filter(Boolean)
                            .join(", ")}
                        </div>
                        <div className="mt-1">
                          {isLive ? (
                            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-primary)]">
                              <span className="animate-live h-[7px] w-[7px] rounded-full bg-[#E70021]" />
                              En cours, fin {ev.endTime}
                            </span>
                          ) : (
                            <span className="text-[13px] text-[var(--text-secondary)] tabular-nums">
                              {formatDurationShort(ev.start, ev.end)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-10 text-center text-[14px] text-[var(--text-secondary)]">
                <Calendar className="h-5 w-5 text-[var(--text-tertiary)]" />
                <span>Aucun cours prévu aujourd&apos;hui.</span>
              </div>
            )}
          </section>

          {/* Card 2: Activité récente (Dernières notes & Absences) */}
          <section className="overflow-hidden rounded-[12px] border border-[var(--border-desktop)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border-desktop)] px-4 py-3.5">
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Activité récente
              </h2>
              <Link
                href="/notes"
                className="text-[13px] font-medium text-[var(--tint-text)] hover:underline"
              >
                Tout voir
              </Link>
            </div>

            {recentGrades.length === 0 && recentAbsences.length === 0 ? (
              <div className="px-4 py-10 text-center text-[14px] text-[var(--text-secondary)]">
                Aucune note ni absence récente.
              </div>
            ) : (
              <div>
                {recentGrades.slice(0, 4).map((item, idx) => (
                  <Link
                    key={`d-grade-${item.notation.code}-${idx}`}
                    href="/notes"
                    className={`flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-elevated)] ${
                      idx > 0 ? "border-t border-[var(--border-desktop)]" : ""
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[var(--bg-fill)] text-[#3A38A8] dark:text-[#CBCAFF]"
                    >
                      <BookOpen className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                        {item.notation.name}
                      </div>
                      <div className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)]">
                        {[
                          item.notation.date,
                          item.classAvg !== null
                            ? `moy. promo ${formatFrenchNumber(item.classAvg)}`
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Nouvelle note"}
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div
                        className={`text-[15px] font-semibold ${
                          item.value >= 14
                            ? "text-[var(--status-success)]"
                            : item.value < 10
                              ? "text-[var(--tint-text)]"
                              : "text-[var(--text-primary)]"
                        }`}
                      >
                        {formatFrenchNumber(item.value)}
                      </div>
                      <div className="text-[12px] text-[var(--text-secondary)]">
                        /20
                      </div>
                    </div>
                  </Link>
                ))}

                {recentAbsences.slice(0, 2).map((abs, idx) => {
                  const justified = isAbsenceJustified(abs.reason);
                  return (
                    <Link
                      key={`d-abs-${idx}`}
                      href="/absences"
                      className={`flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-elevated)] ${
                        recentGrades.length > 0 || idx > 0
                          ? "border-t border-[var(--border-desktop)]"
                          : ""
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full ${
                          justified
                            ? "bg-[var(--status-success-soft)] text-[var(--status-success)]"
                            : "bg-[var(--status-danger-soft)] text-[var(--tint-text)]"
                        }`}
                      >
                        {justified ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Clock className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                          {justified
                            ? "Absence justifiée"
                            : "Absence injustifiée"}
                        </div>
                        <div className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)]">
                          {[abs.course || abs.subject, abs.date]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 tabular-nums text-[14px] font-semibold ${
                          justified
                            ? "text-[var(--text-primary)]"
                            : "text-[var(--tint-text)]"
                        }`}
                      >
                        {abs.duration || "—"}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* Card 3: À venir */}
          <section className="overflow-hidden rounded-[12px] border border-[var(--border-desktop)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border-desktop)] px-4 py-3.5">
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                À venir cette semaine
              </h2>
              <Link
                href="/agenda"
                className="text-[13px] font-medium text-[var(--tint-text)] hover:underline"
              >
                Semaine
              </Link>
            </div>

            {upcomingWeekEvents.length > 0 ? (
              <div>
                {upcomingWeekEvents.map((ev, idx) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectEvent(ev.id)}
                    className={`flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer ${
                      idx > 0 ? "border-t border-[var(--border-desktop)]" : ""
                    }`}
                  >
                    <div className="flex h-[46px] w-[44px] shrink-0 flex-col items-center justify-center rounded-[8px] border border-[var(--border-desktop)] text-center">
                      <span className="text-[11px] font-bold uppercase tracking-[0.04em] text-[var(--tint-text)]">
                        {format(ev.start, "EEE", { locale: fr })
                          .replace(".", "")
                          .slice(0, 3)}
                      </span>
                      <span className="tabular-nums text-[18px] font-semibold leading-[1.15] text-[var(--text-primary)]">
                        {ev.start.getDate()}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                        {ev.courseName}
                      </div>
                      <div className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)] tabular-nums">
                        {[
                          `${ev.startTime} – ${ev.endTime}`,
                          ev.room,
                          ev.type,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="px-4 py-10 text-center text-[14px] text-[var(--text-secondary)]">
                Rien d&apos;autre prévu cette semaine.
              </div>
            )}
          </section>
        </div>
      </div>
      )}
    </>
  );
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

  return (
    <AppShell title="Accueil" isRefreshing={isRevalidating}>
      <DashboardContent
        data={data}
        isFetching={isFetching && !fetchedData && !isDemo}
        error={error}
        onRetry={() => setRetryTick((t) => t + 1)}
        onSelectEvent={(id) => setSelectedEventId(id)}
      />

      <EventDetailModal
        eventId={selectedEventId}
        referenceDate={selectedEvent?.start}
        fallbackEvent={selectedEvent}
        onClose={() => setSelectedEventId(null)}
      />
    </AppShell>
  );
}
