"use client";

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  Calendar,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { COURSE_TYPE_STYLES } from "@/components/ui/AcademicWidgets";
import type { CourseColorKey, ParsedScheduleEvent } from "@/lib/agenda-parser";
import { MiniMonthCalendar } from "./MiniMonthCalendar";
import {
  DESKTOP_HOUR_HEIGHT,
  FILTER_TYPES,
  layoutDayEvents,
  toDateKey,
  type WeekBounds,
} from "./agenda-layout";
import { useHorizontalSwipe } from "./useHorizontalSwipe";

export function DesktopAgendaView({
  weekAnchorDate,
  weekBounds,
  selectedDayDate,
  desktopDays,
  desktopMode,
  todayKey,
  weekRangeLabel,
  isoWeekNumber,
  hiddenTypes,
  groupedByDay,
  startHour,
  endHour,
  nowMs,
  nowInfo,
  isFetching,
  hasAnyEvents,
  canExport,
  lastSyncLabel,
  onPickDate,
  onToggleType,
  onGoToday,
  onPrevRange,
  onNextRange,
  onChangeMode,
  onOpenSubscribe,
  onExportIcs,
  onSelectEvent,
}: {
  weekAnchorDate: Date;
  weekBounds: WeekBounds;
  selectedDayDate: Date;
  desktopDays: Date[];
  desktopMode: "day" | "week";
  todayKey: string;
  weekRangeLabel: string;
  isoWeekNumber: number;
  hiddenTypes: CourseColorKey[];
  groupedByDay: Record<string, ParsedScheduleEvent[]>;
  startHour: number;
  endHour: number;
  nowMs: number;
  nowInfo: { label: string; desktopTopPx: number; mobileTopPx: number } | null;
  isFetching: boolean;
  hasAnyEvents: boolean;
  canExport: boolean;
  lastSyncLabel: string;
  onPickDate: (d: Date) => void;
  onToggleType: (key: CourseColorKey) => void;
  onGoToday: () => void;
  onPrevRange: () => void;
  onNextRange: () => void;
  onChangeMode: (mode: "day" | "week") => void;
  onOpenSubscribe: () => void;
  onExportIcs: () => void;
  onSelectEvent: (id: string) => void;
}) {
  const wheelLockUntilRef = useRef(0);
  const gridSwipe = useHorizontalSwipe({
    onSwipeLeft: onNextRange,
    onSwipeRight: onPrevRange,
    thresholdPx: 64,
    maxDragPx: 96,
  });

  // Keyboard navigation (← / →) when no input or modal is active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"], dialog[open]')) return;

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onPrevRange();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onNextRange();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onPrevRange, onNextRange]);

  // Two-finger horizontal trackpad swipe on desktop when grid does not need horizontal scroll
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      if (el.scrollWidth > el.clientWidth + 2) return;
      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);
      if (absX < 36 || absX <= absY * 1.6) return;

      const now = Date.now();
      if (now < wheelLockUntilRef.current) return;
      wheelLockUntilRef.current = now + 450;

      if (e.deltaX > 0) {
        onNextRange();
      } else {
        onPrevRange();
      }
    },
    [onNextRange, onPrevRange]
  );

  const positionedByDay = useMemo(() => {
    const map: Record<string, ReturnType<typeof layoutDayEvents>> = {};
    for (const dayDate of desktopDays) {
      const key = toDateKey(dayDate);
      map[key] = layoutDayEvents(groupedByDay[key] ?? []);
    }
    return map;
  }, [desktopDays, groupedByDay]);

  const slideAnimClass =
    gridSwipe.enterFrom === "right"
      ? "animate-slide-from-right"
      : gridSwipe.enterFrom === "left"
        ? "animate-slide-from-left"
        : "";

  return (
    <div className="flex min-h-screen">
      {/* Desktop Agenda Mini-Sidebar (>= xl) */}
      <aside
        aria-label="Filtres et mini calendrier"
        className="hidden w-[236px] shrink-0 flex-col gap-6 border-r border-[var(--border-desktop)] bg-[var(--bg-desktop)] px-3.5 py-4 xl:flex"
      >
        <MiniMonthCalendar
          key={`${weekAnchorDate.getFullYear()}-${weekAnchorDate.getMonth()}`}
          anchorDate={weekAnchorDate}
          activeWeekMonday={weekBounds.monday}
          todayKey={todayKey}
          onPickDate={onPickDate}
        />

        {/* Course Type Filter Checkboxes */}
        <div>
          <h2 className="mb-1.5 px-1.5 text-[0.75rem] font-semibold text-[var(--text-secondary)]">
            Types de cours
          </h2>
          <div className="space-y-0.5">
            {FILTER_TYPES.map((t) => {
              const checked = !hiddenTypes.includes(t.key);
              const st = COURSE_TYPE_STYLES[t.key];
              return (
                <label
                  key={t.key}
                  className="flex min-h-8 w-full items-center gap-2.5 rounded-[7px] px-1.5 text-left text-[0.8125rem] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleType(t.key)}
                      style={{
                        borderColor: st.hex,
                        backgroundColor: checked ? st.hex : "transparent",
                      }}
                      className="peer h-4 w-4 appearance-none rounded-[4px] border-[1.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tint)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-desktop)] forced-colors:appearance-auto cursor-pointer"
                    />
                    {checked && (
                      <Check
                        aria-hidden="true"
                        className="pointer-events-none absolute h-3 w-3 text-white forced-colors:hidden"
                        strokeWidth={3}
                      />
                    )}
                  </span>
                  <span className="flex-1 truncate">{t.label}</span>
                  <span className="text-[0.75rem] text-[var(--text-secondary)]">
                    {t.code}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="px-1.5 text-[0.8125rem] leading-[1.5] text-[var(--text-secondary)]">
          <p>{lastSyncLabel}.</p>
          <div className="mt-1 flex flex-col items-start gap-1">
            <button
              type="button"
              onClick={onOpenSubscribe}
              className="inline-flex items-center gap-1.5 font-medium text-[var(--tint-text)] hover:underline cursor-pointer"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>S&apos;abonner au calendrier</span>
            </button>
            <button
              type="button"
              onClick={onExportIcs}
              disabled={!canExport}
              className="text-[0.75rem] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline disabled:opacity-40 cursor-pointer"
            >
              Exporter la semaine (.ics)
            </button>
          </div>
        </div>
      </aside>

      {/* Desktop Main Calendar Grid */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-[var(--border-desktop)] px-5 py-3">
          <button
            type="button"
            onClick={onGoToday}
            className="inline-flex min-h-[34px] items-center rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[0.875rem] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            Aujourd&apos;hui
          </button>
          <div className="flex items-center">
            <button
              type="button"
              onClick={onPrevRange}
              aria-label="Semaine précédente"
              className="flex h-[34px] w-8 items-center justify-center rounded-[8px] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNextRange}
              aria-label="Semaine suivante"
              className="flex h-[34px] w-8 items-center justify-center rounded-[8px] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <h1 className="text-[1.25rem] font-bold text-[var(--text-primary)]">
            {desktopMode === "day"
              ? format(selectedDayDate, "EEEE d MMMM yyyy", { locale: fr })
              : weekRangeLabel}
          </h1>
          <span className="text-[0.8125rem] text-[var(--text-secondary)] tabular-nums">
            Semaine {isoWeekNumber}
          </span>

          <div className="ml-auto flex items-center gap-2.5">
            <SegmentedControl
              size="sm"
              variant="group"
              ariaLabel="Mode d'affichage de l'agenda"
              value={desktopMode}
              onChange={onChangeMode}
              options={[
                { value: "day", label: "Jour" },
                { value: "week", label: "Semaine" },
              ]}
              className="w-[172px]"
            />
            <button
              type="button"
              onClick={onExportIcs}
              disabled={!canExport}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[0.875rem] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
            >
              <CalendarPlus className="h-4 w-4" />
              <span>Exporter</span>
            </button>
          </div>
        </div>

        {/* Empty Week Banner */}
        {!isFetching && !hasAnyEvents && (
          <div className="flex items-center justify-center gap-2 border-b border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-4 py-3 text-[0.875rem] text-[var(--text-secondary)]">
            <Calendar className="h-4 w-4 shrink-0" />
            <span>Aucun cours prévu cette semaine.</span>
          </div>
        )}

        {/* Column Headers + Time Grid (swipeable on touch/trackpad) */}
        <div
          onWheel={handleWheel}
          {...gridSwipe.handlers}
          className="flex-1 touch-pan-y overflow-x-auto"
        >
          <div
            style={{
              transform: gridSwipe.dragX
                ? `translateX(${gridSwipe.dragX}px)`
                : undefined,
              transition: gridSwipe.isDragging
                ? "none"
                : "transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            className={`min-w-[620px] ${slideAnimClass}`}
          >
            {/* Day Column Headers */}
            <div
              className="grid border-b border-[var(--border-desktop)]"
              style={{
                gridTemplateColumns: `56px repeat(${desktopDays.length}, minmax(0, 1fr))`,
              }}
            >
              <div />
              {desktopDays.map((dayDate) => {
                const key = toDateKey(dayDate);
                const isToday = key === todayKey;
                const shortDay = format(dayDate, "EEE", { locale: fr })
                  .replace(".", "")
                  .toUpperCase();
                return (
                  <div
                    key={key}
                    className="flex items-center gap-1.5 border-l border-[var(--border-desktop)] px-2.5 py-2.5"
                  >
                    <span
                      className={`text-[0.75rem] font-semibold ${
                        isToday
                          ? "text-[var(--tint-text)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {shortDay}
                    </span>
                    <span
                      className={`tabular-nums text-[1.25rem] ${
                        isToday
                          ? "inline-flex h-[30px] w-[30px] items-center justify-center rounded-full bg-[#E70021] font-semibold text-white"
                          : "font-normal text-[var(--text-primary)]"
                      }`}
                    >
                      {dayDate.getDate()}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Grid Body */}
            <div
              className="relative grid"
              style={{
                gridTemplateColumns: `56px repeat(${desktopDays.length}, minmax(0, 1fr))`,
                height: `${(endHour - startHour) * DESKTOP_HOUR_HEIGHT + 16}px`,
              }}
            >
              {/* Horizontal Hour Lines across columns */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 bottom-0 left-[56px] z-0"
              >
                {Array.from(
                  { length: endHour - startHour + 1 },
                  (_, i) => i
                ).map((i) => (
                  <span
                    key={i}
                    style={{ top: `${i * DESKTOP_HOUR_HEIGHT + 8}px` }}
                    className="absolute inset-x-0 h-px bg-[var(--border-row)]"
                  />
                ))}
              </div>

              {/* Time Gutter */}
              <div className="relative">
                {Array.from(
                  { length: endHour - startHour + 1 },
                  (_, i) => startHour + i
                ).map((hour, i) => (
                  <span
                    key={hour}
                    style={{ top: `${i * DESKTOP_HOUR_HEIGHT + 1}px` }}
                    className="tabular-nums absolute right-2 text-[0.75rem] text-[var(--text-secondary)]"
                  >
                    {String(hour).padStart(2, "0")}:00
                  </span>
                ))}
                {nowInfo &&
                  desktopDays.some((d) => toDateKey(d) === todayKey) && (
                    <span
                      style={{ top: `${nowInfo.desktopTopPx + 1}px` }}
                      className="tabular-nums absolute right-1.5 z-20 bg-[var(--bg-desktop)] px-0.5 text-[0.75rem] font-semibold text-[var(--tint-text)]"
                    >
                      {nowInfo.label}
                    </span>
                  )}
              </div>

              {/* Day Columns */}
              {desktopDays.map((dayDate) => {
                const key = toDateKey(dayDate);
                const isToday = key === todayKey;
                const positionedEvents = positionedByDay[key] ?? [];

                return (
                  <div
                    key={key}
                    className="relative border-l border-[var(--border-desktop)]"
                  >
                    {/* Live Current Time Line */}
                    {isToday && nowInfo && (
                      <div
                        aria-hidden="true"
                        style={{ top: `${nowInfo.desktopTopPx + 8}px` }}
                        className="pointer-events-none absolute inset-x-0 z-30 flex items-center"
                      >
                        <span className="-ml-[4.5px] h-[9px] w-[9px] rounded-full bg-[#E70021]" />
                        <span className="h-[1.5px] flex-1 bg-[#E70021]" />
                      </div>
                    )}

                    {/* Event Cards */}
                    {positionedEvents.map(({ event: ev, lane, totalLanes }) => {
                      const startMinutes =
                        ev.start.getHours() * 60 + ev.start.getMinutes();
                      const endMinutes =
                        ev.end.getHours() * 60 + ev.end.getMinutes();
                      const clampedStart = Math.max(
                        startHour * 60,
                        Math.min(endHour * 60, startMinutes)
                      );
                      const clampedEnd = Math.max(
                        clampedStart + 30,
                        Math.min(endHour * 60, endMinutes)
                      );
                      const topPx =
                        ((clampedStart - startHour * 60) / 60) *
                          DESKTOP_HOUR_HEIGHT +
                        9;
                      const heightPx = Math.max(
                        ((clampedEnd - clampedStart) / 60) *
                          DESKTOP_HOUR_HEIGHT -
                          3,
                        34
                      );
                      const st = COURSE_TYPE_STYLES[ev.colorKey];
                      const isLive =
                        nowMs >= ev.start.getTime() &&
                        nowMs <= ev.end.getTime();
                      const widthPct = 100 / totalLanes;
                      const leftPct = lane * widthPct;

                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onSelectEvent(ev.id)}
                          style={{
                            top: `${topPx}px`,
                            height: `${heightPx}px`,
                            left: `calc(${leftPct}% + 4px)`,
                            width: `calc(${widthPct}% - 10px)`,
                          }}
                          className={`absolute z-10 flex flex-col overflow-hidden rounded-[6px] ${st.cardBg} py-[5px] pr-2 pl-[11px] text-left transition-all hover:z-20 hover:shadow-md cursor-pointer ${
                            isLive
                              ? "ring-[1.5px] ring-inset ring-[#E70021]"
                              : ""
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`absolute inset-y-0 left-0 w-[3px] ${st.rail}`}
                          />
                          <span className="line-clamp-2 text-[0.8125rem] font-semibold leading-[1.3]">
                            {ev.courseName}
                          </span>
                          {heightPx >= 46 && (
                            <span className="truncate text-[0.75rem] leading-[1.35] opacity-90 tabular-nums">
                              {ev.startTime} – {ev.endTime}
                            </span>
                          )}
                          {heightPx >= 64 && (
                            <span className="truncate text-[0.6875rem] font-medium leading-[1.35] opacity-90">
                              {[ev.type, ev.room].filter(Boolean).join(" · ")}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
