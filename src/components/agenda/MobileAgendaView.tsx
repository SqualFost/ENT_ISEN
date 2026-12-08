"use client";

import React from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Calendar, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { COURSE_TYPE_STYLES } from "@/components/ui/AcademicWidgets";
import type { ParsedScheduleEvent } from "@/lib/agenda-parser";
import {
  DAY_LABELS_SHORT,
  MOBILE_HOUR_HEIGHT,
  toDateKey,
  type PositionedDayEvent,
  type WeekBounds,
} from "./agenda-layout";

export function MobileAgendaView({
  weekBounds,
  selectedDayIndex,
  selectedDayDate,
  selectedDayKey,
  monthHeading,
  todayKey,
  groupedByDay,
  mobileDayEvents,
  positionedMobileEvents,
  startHour,
  endHour,
  nowInfo,
  isFetching,
  isDemo,
  onPrevWeek,
  onNextWeek,
  onGoToday,
  onOpenSearch,
  onSelectDayIndex,
  onSelectEvent,
}: {
  weekBounds: WeekBounds;
  selectedDayIndex: number;
  selectedDayDate: Date;
  selectedDayKey: string;
  monthHeading: string;
  todayKey: string;
  groupedByDay: Record<string, ParsedScheduleEvent[]>;
  mobileDayEvents: ParsedScheduleEvent[];
  positionedMobileEvents: PositionedDayEvent[];
  startHour: number;
  endHour: number;
  nowInfo: { label: string; desktopTopPx: number; mobileTopPx: number } | null;
  isFetching: boolean;
  isDemo: boolean;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onGoToday: () => void;
  onOpenSearch: () => void;
  onSelectDayIndex: (idx: number) => void;
  onSelectEvent: (id: string) => void;
}) {
  return (
    <div className="flex min-h-[calc(100vh-80px)] flex-col bg-[var(--bg-surface)]">
      {/* Top iOS Calendar Bar */}
      <div className="flex h-11 items-center justify-between px-4 pt-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrevWeek}
            aria-label="Semaine précédente"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--tint-text)] cursor-pointer"
          >
            <ChevronLeft className="h-[22px] w-[22px]" strokeWidth={2.2} />
          </button>
          <span className="tabular-nums text-[16px] font-medium text-[var(--tint-text)]">
            {selectedDayDate.getFullYear()}
          </span>
          <button
            type="button"
            onClick={onNextWeek}
            aria-label="Semaine suivante"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--tint-text)] cursor-pointer"
          >
            <ChevronRight className="h-[22px] w-[22px]" strokeWidth={2.2} />
          </button>
        </div>

        <div className="flex items-center gap-4 text-[var(--tint-text)]">
          <button
            type="button"
            onClick={onGoToday}
            className="text-[16px] font-medium cursor-pointer"
          >
            Aujourd&apos;hui
          </button>
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Rechercher"
            className="flex h-9 w-9 items-center justify-center cursor-pointer"
          >
            <Search className="h-[21px] w-[21px]" strokeWidth={2} />
          </button>
        </div>
      </div>

      <h1 className="px-5 pt-0.5 text-[34px] font-bold leading-[1.15] tracking-[0.01em] text-[var(--text-primary)]">
        {monthHeading}
      </h1>

      {/* 7-Day Selector Strip */}
      <div
        role="tablist"
        aria-label="Sélection du jour"
        className="mt-2.5 grid grid-cols-7 px-3"
      >
        {weekBounds.days7.map((dayDate, idx) => {
          const key = toDateKey(dayDate);
          const isSelected = idx === selectedDayIndex;
          const isToday = key === todayKey;
          const hasEvents = (groupedByDay[key]?.length ?? 0) > 0;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-label={format(dayDate, "d MMMM", { locale: fr })}
              onClick={() => onSelectDayIndex(idx)}
              className="flex flex-col items-center gap-1 py-1 cursor-pointer"
            >
              <span className="text-[12px] text-[var(--text-secondary)]">
                {DAY_LABELS_SHORT[idx]}
              </span>
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full tabular-nums text-[19px] transition-colors ${
                  isSelected
                    ? isToday
                      ? "bg-[#E70021] font-semibold text-white"
                      : "bg-[var(--text-primary)] font-semibold text-[var(--bg-surface)]"
                    : isToday
                      ? "font-semibold text-[var(--tint-text)]"
                      : "font-normal text-[var(--text-primary)]"
                }`}
              >
                {dayDate.getDate()}
              </span>
              <span
                className={`h-1 w-1 rounded-full ${
                  hasEvents ? "bg-[var(--text-tertiary)]" : "bg-transparent"
                }`}
              />
            </button>
          );
        })}
      </div>

      <p className="mt-1.5 text-center text-[15px] font-medium capitalize text-[var(--text-primary)]">
        {format(selectedDayDate, "EEEE d MMMM yyyy", { locale: fr })}
      </p>

      <div className="mt-2.5 h-px bg-[var(--border-subtle)]" />

      {/* Mobile Hourly Timeline */}
      {isFetching && !isDemo ? (
        <div className="space-y-3 p-4">
          <div className="h-24 animate-pulse rounded-[12px] bg-[var(--bg-fill)]" />
          <div className="h-24 animate-pulse rounded-[12px] bg-[var(--bg-fill)]" />
        </div>
      ) : mobileDayEvents.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center">
          <Calendar className="h-7 w-7 text-[var(--text-tertiary)]" />
          <p className="text-[17px] font-semibold text-[var(--text-primary)]">
            Aucun cours prévu ce jour.
          </p>
          <p className="text-[14px] text-[var(--text-secondary)]">
            Sélectionne un autre jour de la semaine ci-dessus.
          </p>
        </div>
      ) : (
        <div
          className="relative mx-4 mt-2 mb-6 shrink-0"
          style={{
            height: `${(endHour - startHour) * MOBILE_HOUR_HEIGHT + 24}px`,
          }}
        >
          {/* Hour Grid Lines */}
          {Array.from(
            { length: endHour - startHour + 1 },
            (_, i) => startHour + i
          ).map((hour, i) => (
            <React.Fragment key={hour}>
              <span
                style={{ top: `${i * MOBILE_HOUR_HEIGHT + 2}px` }}
                className="tabular-nums absolute left-0 w-[42px] text-right text-[12px] text-[var(--text-secondary)]"
              >
                {String(hour).padStart(2, "0")}:00
              </span>
              <span
                aria-hidden="true"
                style={{ top: `${i * MOBILE_HOUR_HEIGHT + 10}px` }}
                className="absolute right-0 left-[50px] h-px bg-[var(--border-subtle)]"
              />
            </React.Fragment>
          ))}

          {/* Event Blocks */}
          {positionedMobileEvents.map(({ event: ev, lane, totalLanes }) => {
            const startMin = ev.start.getHours() * 60 + ev.start.getMinutes();
            const endMin = ev.end.getHours() * 60 + ev.end.getMinutes();
            const clampedStart = Math.max(
              startHour * 60,
              Math.min(endHour * 60, startMin)
            );
            const clampedEnd = Math.max(
              clampedStart + 30,
              Math.min(endHour * 60, endMin)
            );
            const topPx =
              ((clampedStart - startHour * 60) / 60) * MOBILE_HOUR_HEIGHT + 11;
            const heightPx = Math.max(
              ((clampedEnd - clampedStart) / 60) * MOBILE_HOUR_HEIGHT - 2,
              40
            );
            const st = COURSE_TYPE_STYLES[ev.colorKey];
            const widthPct = 100 / totalLanes;
            const leftPct = lane * widthPct;

            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectEvent(ev.id)}
                aria-label={`${ev.courseName}, ${ev.startTime} à ${ev.endTime}`}
                style={{
                  top: `${topPx}px`,
                  height: `${heightPx}px`,
                  left: `calc(52px + (100% - 52px) * ${leftPct / 100})`,
                  width: `calc((100% - 52px) * ${widthPct / 100} - ${totalLanes > 1 ? 3 : 0}px)`,
                }}
                className={`absolute overflow-hidden rounded-[6px] ${st.cardBg} py-1.5 pr-2 pl-2.5 text-left transition-opacity active:opacity-85 cursor-pointer`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 w-[3px] ${st.rail}`}
                />
                <span className="block truncate text-[13px] font-semibold leading-[1.3]">
                  {ev.courseName}
                </span>
                <span className="block truncate text-[12px] leading-[1.3] opacity-90 tabular-nums">
                  {[ev.room, `${ev.startTime} – ${ev.endTime}`]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {heightPx >= 70 && ev.teacher && (
                  <span className="block truncate text-[12px] leading-[1.3] opacity-75">
                    {ev.teacher}
                  </span>
                )}
              </button>
            );
          })}

          {/* Live Current Time Line */}
          {selectedDayKey === todayKey && nowInfo && (
            <div
              aria-hidden="true"
              style={{ top: `${nowInfo.mobileTopPx + 2}px` }}
              className="pointer-events-none absolute inset-x-0 z-20 flex h-4 items-center"
            >
              <span className="tabular-nums w-[42px] bg-[var(--bg-surface)] text-right text-[12px] font-semibold text-[#E70021]">
                {nowInfo.label}
              </span>
              <span className="ml-1 h-2 w-2 rounded-full bg-[#E70021]" />
              <span className="h-[1.5px] flex-1 bg-[#E70021]" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
