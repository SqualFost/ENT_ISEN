"use client";

import React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  BookMarked,
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  GraduationCap,
  MapPin,
  MessageSquarePlus,
  RefreshCw,
  Search,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/BrandLogo";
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
  isAbsenceJustified,
  type RecentGradeItem,
} from "./dashboard-helpers";

export function MobileDashboard({
  firstName,
  profilePhoto,
  todayFormatted,
  isFetching,
  isRefreshing,
  currentOrNext,
  courseTiming,
  gradeResult,
  activeCursus,
  recentAbsences,
  recentGrades,
  laterTodayCourses,
  onOpenSearch,
  onOpenSuggestions,
  onRefresh,
  onSelectEvent,
}: {
  firstName: string;
  profilePhoto?: string | null;
  todayFormatted: string;
  isFetching: boolean;
  isRefreshing: boolean;
  currentOrNext: CurrentOrNextCourse;
  courseTiming: { pct: number; remainingMin: number } | null;
  gradeResult: GradesComputationResult | null;
  activeCursus: StructureSelection | null;
  recentAbsences: Absence[];
  recentGrades: RecentGradeItem[];
  laterTodayCourses: ParsedScheduleEvent[];
  onOpenSearch: () => void;
  onOpenSuggestions: () => void;
  onRefresh: () => void;
  onSelectEvent: (id: string) => void;
}) {
  const heroEv = currentOrNext.event;

  return (
    <div className="flex flex-col gap-4">
      {/* Top Mobile Action Strip */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/profil"
          aria-label="Mon profil"
          className="flex min-w-0 items-center gap-2.5 rounded-full"
        >
          <UserAvatar
            size={44}
            src={profilePhoto}
            alt={firstName ? `Photo de ${firstName}` : "Photo de profil"}
          />
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold leading-tight text-[var(--text-primary)]">
              {firstName ? `Bonjour ${firstName}` : "Bonjour"}
            </h1>
            <div className="truncate text-xs text-[var(--text-secondary)]">
              {todayFormatted}
            </div>
          </div>
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Rechercher un prof, une salle, un cours"
            className="flex h-[44px] w-[44px] items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
          >
            <Search className="h-[19px] w-[19px]" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={onRefresh}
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
          <div className="flex items-center gap-2 text-[0.9375rem] font-semibold">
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
            <span className="ml-auto rounded-[6px] bg-white/14 px-2 py-[3px] text-[0.8125rem] font-semibold">
              {heroEv.type}
            </span>
          </div>

          <div className="mt-3.5 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[0.8125rem] text-white/70">
                {heroEv.room ? "Salle" : "Horaire"}
              </div>
              <div className="tabular-nums truncate text-[2.875rem] font-bold leading-none tracking-[-0.03em]">
                {heroEv.room || heroEv.startTime}
              </div>
            </div>
            <div className="shrink-0 pb-1 text-right text-[0.8125rem] leading-[1.4] text-white/70 tabular-nums">
              {heroEv.startTime} – {heroEv.endTime}
            </div>
          </div>

          <h2 className="mt-4 text-xl font-semibold leading-[1.25] text-white">
            {heroEv.courseName}
          </h2>
          {heroEv.teacher && (
            <p className="mt-0.5 text-[0.9375rem] text-white/70">{heroEv.teacher}</p>
          )}

          {courseTiming && (
            <>
              <progress
                value={courseTiming.pct}
                max={100}
                aria-label={`${courseTiming.pct} % du cours écoulé, fin dans ${courseTiming.remainingMin} minutes`}
                className="mt-4 block h-1 w-full appearance-none overflow-hidden rounded-[2px] border-0 bg-white/18 [&::-webkit-progress-bar]:rounded-[2px] [&::-webkit-progress-bar]:bg-white/18 [&::-webkit-progress-value]:rounded-[2px] [&::-webkit-progress-value]:bg-[#FF3347] [&::-moz-progress-bar]:rounded-[2px] [&::-moz-progress-bar]:bg-[#FF3347] forced-colors:border forced-colors:border-[CanvasText] forced-colors:[&::-webkit-progress-value]:bg-[Highlight] forced-colors:[&::-moz-progress-bar]:bg-[Highlight]"
              />
              <div className="mt-1.5 flex justify-between text-[0.8125rem] text-white/70 tabular-nums">
                <span>{heroEv.startTime}</span>
                <span>fin dans {courseTiming.remainingMin} min</span>
              </div>
            </>
          )}

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => onSelectEvent(heroEv.id)}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-white py-2 text-[0.9375rem] font-semibold text-[#15161A] cursor-pointer"
            >
              <MapPin className="h-[17px] w-[17px]" strokeWidth={2.2} />
              <span>Détails</span>
            </button>
            <Link
              href="/agenda"
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-white/12 py-2 text-[0.9375rem] font-semibold text-white"
            >
              <Calendar className="h-[17px] w-[17px]" strokeWidth={2.2} />
              <span>Agenda</span>
            </Link>
          </div>
        </section>
      ) : (
        <section className="rounded-[20px] bg-[#15161A] p-5 text-white dark:bg-[#1C1C1E] dark:ring-1 dark:ring-[#38383A]">
          <p className="text-[0.8125rem] text-white/70">{todayFormatted}</p>
          <h2 className="mt-1 text-[1.375rem] font-bold">
            {firstName ? `Bonjour ${firstName}` : "Bonjour"}
          </h2>
          <p className="mt-2 text-[0.9375rem] text-white/75">
            Aucun cours à venir cette semaine.
          </p>
          <Link
            href="/agenda"
            className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-[12px] bg-white/14 px-4 py-2 text-sm font-semibold text-white"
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
          <div className="tabular-nums text-base font-semibold">
            {gradeResult?.stats.moyenne !== null &&
            gradeResult?.stats.moyenne !== undefined
              ? `Moyenne ${formatFrenchNumber(gradeResult.stats.moyenne)}/20`
              : "Notes & Moyenne"}
          </div>
          <div className="mt-0.5 truncate text-[0.8125rem] text-[var(--text-secondary)]">
            {gradeResult
              ? `${gradeResult.stats.ects} / ${gradeResult.stats.totalEcts} ECTS · ${activeCursus?.semester ?? ""}`
              : "Ouvrir le suivi des notes"}
          </div>
        </div>
        <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--text-tertiary)]" />
      </Link>

      {/* Activité Card (Grades + Absences) */}
      <section className="rounded-[16px] bg-[var(--bg-surface)]">
        <h2 className="px-4 pt-4 pb-1 text-[1.0625rem] font-bold text-[var(--text-primary)]">
          Activité
        </h2>

        {recentGrades.length === 0 && recentAbsences.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[var(--text-secondary)]">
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
                    <div className="truncate text-base font-medium">
                      {justified ? "Absence justifiée" : "Absence injustifiée"}
                    </div>
                    <div className="mt-0.5 truncate text-[0.8125rem] text-[var(--text-secondary)]">
                      {[abs.course || abs.subject, abs.date]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <span
                      className={`tabular-nums text-base font-semibold ${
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
                  <div className="truncate text-base font-medium">
                    {item.notation.name}
                  </div>
                  <div className="mt-0.5 truncate text-[0.8125rem] text-[var(--text-secondary)]">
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
                    className={`tabular-nums text-base font-semibold ${
                      item.value >= 14
                        ? "text-[var(--status-success)]"
                        : item.value < 10
                          ? "text-[var(--tint-text)]"
                          : "text-[var(--text-primary)]"
                    }`}
                  >
                    {formatFrenchNumber(item.value)}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    /20
                  </span>
                </div>
              </Link>
            ))}

            <Link
              href="/notes"
              className="flex min-h-[44px] items-center px-4 pb-1 text-[0.9375rem] font-semibold text-[var(--tint-text)]"
            >
              Tout voir
            </Link>
          </div>
        )}
      </section>

      {/* Plus tard aujourd'hui horizontal strip */}
      {laterTodayCourses.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="px-1 text-[1.0625rem] font-bold text-[var(--text-primary)]">
            Plus tard aujourd&apos;hui
          </h2>
          <div className="noscroll scroll-fade-x -mx-4 flex gap-2.5 overflow-x-auto px-4">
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
                  <span className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                    {ev.startTime} – {ev.endTime}
                  </span>
                  <span className="line-clamp-2 text-base font-semibold leading-[1.25] text-[var(--text-primary)]">
                    {ev.courseName}
                  </span>
                  <span className="truncate text-[0.8125rem] text-[var(--text-secondary)]">
                    {[ev.room, ev.type].filter(Boolean).join(", ")}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick Summary Pill Card (Annales de partiels) */}
      <Link
        href="/annales"
        className="flex items-center gap-3 rounded-[16px] bg-[var(--bg-surface)] px-4 py-3 text-[var(--text-primary)]"
      >
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-fill)] text-[#3A38A8] dark:text-[#CBCAFF]"
        >
          <BookMarked className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-base font-semibold">Annales de partiels</div>
          <div className="mt-0.5 truncate text-[0.8125rem] text-[var(--text-secondary)]">
            Sujets, corrigés &amp; fiches de ta promo
          </div>
        </div>
        <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--text-tertiary)]" />
      </Link>

      {/* Suggestions & Retours Pill Card */}
      <button
        type="button"
        onClick={onOpenSuggestions}
        className="flex w-full items-center gap-3 rounded-[16px] bg-[var(--bg-surface)] px-4 py-3 text-left text-[var(--text-primary)] transition-opacity active:opacity-80 cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--status-danger-soft)] text-[var(--tint-text)]"
        >
          <MessageSquarePlus className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[0.9375rem] font-semibold">
            Une idée ou un bug ?
          </div>
          <div className="mt-0.5 truncate text-[0.8125rem] text-[var(--text-secondary)]">
            Envoyer une suggestion directement depuis l&apos;ENT
          </div>
        </div>
        <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--text-tertiary)]" />
      </button>
    </div>
  );
}
