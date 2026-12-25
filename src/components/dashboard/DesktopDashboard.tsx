"use client";

import React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  BookOpen,
  Calendar,
  Check,
  Clock,
  GraduationCap,
  RefreshCw,
} from "lucide-react";
import {
  COURSE_TYPE_STYLES,
  formatFrenchNumber,
} from "@/components/ui/AcademicWidgets";
import type {
  CurrentOrNextCourse,
  ParsedScheduleEvent,
} from "@/lib/agenda-parser";
import type { GradesComputationResult } from "@/lib/grades-engine";
import type { StructureSelection } from "@/data/structures_notes";
import type { Absence } from "@/types/isen";
import {
  formatDurationShort,
  isAbsenceJustified,
  type AbsenceStatsSummary,
  type RecentGradeItem,
} from "./dashboard-helpers";

export function DesktopDashboard({
  firstName,
  todayFormatted,
  lastSyncLabel,
  isRefreshing,
  currentOrNext,
  todayCourses,
  laterTodayCourses,
  upcomingWeekEvents,
  gradeResult,
  activeCursus,
  absenceStats,
  recentGrades,
  recentAbsences,
  onRefresh,
  onSelectEvent,
}: {
  firstName: string;
  todayFormatted: string;
  lastSyncLabel: string;
  isRefreshing: boolean;
  currentOrNext: CurrentOrNextCourse;
  todayCourses: ParsedScheduleEvent[];
  laterTodayCourses: ParsedScheduleEvent[];
  upcomingWeekEvents: ParsedScheduleEvent[];
  gradeResult: GradesComputationResult | null;
  activeCursus: StructureSelection | null;
  absenceStats: AbsenceStatsSummary;
  recentGrades: RecentGradeItem[];
  recentAbsences: Absence[];
  onRefresh: () => void;
  onSelectEvent: (id: string) => void;
}) {
  const heroEv = currentOrNext.event;

  return (
    <div>
      {/* Desktop Greeting Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[0.8125rem] text-[var(--text-secondary)]">
            {todayFormatted}
          </p>
          <h1 className="mt-1 text-[1.75rem] font-bold tracking-[-0.01em] text-[var(--text-primary)]">
            {firstName ? `Bonjour ${firstName}` : "Bonjour"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCursus && (
            <Link
              href="/profil"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 py-1 text-[0.8125rem] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <GraduationCap className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>
                {activeCursus.year} · {activeCursus.semester}
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Actualiser les données"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 py-1 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] disabled:opacity-50 cursor-pointer"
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
        <p className="max-w-[60em] text-[1.1875rem] leading-[1.5] tracking-[-0.005em] text-[var(--text-primary)]">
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

        <p className="mt-2 text-sm text-[var(--text-secondary)] tabular-nums">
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
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Aujourd&apos;hui
            </h2>
            <Link
              href="/agenda"
              className="text-[0.8125rem] font-medium text-[#E70021] hover:underline dark:text-[#FF6B7A]"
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
                      idx > 0 ? "border-t border-[var(--border-desktop)]" : ""
                    } ${isLive ? "bg-[var(--bg-elevated)]" : ""}`}
                  >
                    <div className="w-11 shrink-0 tabular-nums">
                      <div className="text-sm font-semibold text-[var(--text-primary)]">
                        {ev.startTime}
                      </div>
                      <div className="text-[0.8125rem] text-[var(--text-secondary)]">
                        {ev.endTime}
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`w-[3px] shrink-0 rounded-[2px] ${st.rail}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {ev.courseName}
                      </div>
                      <div className="mt-0.5 truncate text-[0.8125rem] text-[var(--text-secondary)]">
                        {[ev.room, ev.type, ev.teacher]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                      <div className="mt-1">
                        {isLive ? (
                          <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-[var(--text-primary)]">
                            <span className="animate-live h-[7px] w-[7px] rounded-full bg-[#E70021]" />
                            En cours, fin {ev.endTime}
                          </span>
                        ) : (
                          <span className="text-[0.8125rem] text-[var(--text-secondary)] tabular-nums">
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
            <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-10 text-center text-sm text-[var(--text-secondary)]">
              <Calendar className="h-5 w-5 text-[var(--text-tertiary)]" />
              <span>Aucun cours prévu aujourd&apos;hui.</span>
            </div>
          )}
        </section>

        {/* Card 2: Activité récente (Dernières notes & Absences) */}
        <section className="overflow-hidden rounded-[12px] border border-[var(--border-desktop)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-desktop)] px-4 py-3.5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Activité récente
            </h2>
            <Link
              href="/notes"
              className="text-[0.8125rem] font-medium text-[var(--tint-text)] hover:underline"
            >
              Tout voir
            </Link>
          </div>

          {recentGrades.length === 0 && recentAbsences.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-[var(--text-secondary)]">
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
                    <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {item.notation.name}
                    </div>
                    <div className="mt-0.5 truncate text-[0.8125rem] text-[var(--text-secondary)]">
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
                      className={`text-[0.9375rem] font-semibold ${
                        item.value >= 14
                          ? "text-[var(--status-success)]"
                          : item.value < 10
                            ? "text-[var(--tint-text)]"
                            : "text-[var(--text-primary)]"
                      }`}
                    >
                      {formatFrenchNumber(item.value)}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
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
                      <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {justified
                          ? "Absence justifiée"
                          : "Absence injustifiée"}
                      </div>
                      <div className="mt-0.5 truncate text-[0.8125rem] text-[var(--text-secondary)]">
                        {[abs.course || abs.subject, abs.date]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 tabular-nums text-sm font-semibold ${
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
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              À venir cette semaine
            </h2>
            <Link
              href="/agenda"
              className="text-[0.8125rem] font-medium text-[var(--tint-text)] hover:underline"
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
                  <div className="flex min-h-[46px] w-[44px] shrink-0 flex-col items-center justify-center rounded-[8px] border border-[var(--border-desktop)] py-1 text-center">
                    <span className="text-[0.6875rem] font-bold uppercase tracking-[0.04em] text-[var(--tint-text)]">
                      {format(ev.start, "EEE", { locale: fr })
                        .replace(".", "")
                        .slice(0, 3)}
                    </span>
                    <span className="tabular-nums text-lg font-semibold leading-[1.15] text-[var(--text-primary)]">
                      {ev.start.getDate()}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {ev.courseName}
                    </div>
                    <div className="mt-0.5 truncate text-[0.8125rem] text-[var(--text-secondary)] tabular-nums">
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
            <div className="px-4 py-10 text-center text-sm text-[var(--text-secondary)]">
              Rien d&apos;autre prévu cette semaine.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
