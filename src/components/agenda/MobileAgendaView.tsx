"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  Calendar,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { COURSE_TYPE_STYLES } from "@/components/ui/AcademicWidgets";
import type { ParsedScheduleEvent } from "@/lib/agenda-parser";
import {
  DAY_LABELS_SHORT,
  MOBILE_HOUR_HEIGHT,
  layoutDayEvents,
  toDateKey,
  type WeekBounds,
} from "./agenda-layout";
import { useHorizontalSwipe } from "./useHorizontalSwipe";

const DayTimelinePane = React.memo(function DayTimelinePane({
  dayKey,
  todayKey,
  events,
  startHour,
  endHour,
  nowInfo,
  isLoading,
  onSelectEvent,
}: {
  dayKey: string;
  todayKey: string;
  events: ParsedScheduleEvent[];
  startHour: number;
  endHour: number;
  nowInfo: { label: string; desktopTopPx: number; mobileTopPx: number } | null;
  isLoading: boolean;
  onSelectEvent: (id: string) => void;
}) {
  const positioned = useMemo(() => layoutDayEvents(events), [events]);

  if (isLoading) {
    return (
      <div className="space-y-3 p-4">
        <div className="h-24 animate-pulse rounded-[12px] bg-[var(--bg-fill)]" />
        <div className="h-24 animate-pulse rounded-[12px] bg-[var(--bg-fill)]" />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="flex min-h-[320px] flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center">
        <Calendar className="h-7 w-7 text-[var(--text-tertiary)]" />
        <p className="text-[17px] font-semibold text-[var(--text-primary)]">
          Aucun cours prévu ce jour.
        </p>
        <p className="text-[14px] text-[var(--text-secondary)]">
          Glisse à gauche ou à droite pour changer de jour.
        </p>
      </div>
    );
  }

  return (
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
      {positioned.map(({ event: ev, lane, totalLanes }) => {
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
      {dayKey === todayKey && nowInfo && (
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
  );
});

type CarouselPhase = "idle" | "dragging" | "settling";

export function MobileAgendaView({
  weekBounds,
  selectedDayIndex,
  selectedDayDate,
  selectedDayKey,
  prevDayKey,
  nextDayKey,
  monthHeading,
  todayKey,
  groupedByDay,
  prevDayEvents,
  mobileDayEvents,
  nextDayEvents,
  startHour,
  endHour,
  nowInfo,
  isFetching,
  isDemo,
  onPrevWeek,
  onNextWeek,
  onPrevDay,
  onNextDay,
  onGoToday,
  onOpenSearch,
  onOpenSubscribe,
  onSelectDayIndex,
  onSelectEvent,
}: {
  weekBounds: WeekBounds;
  selectedDayIndex: number;
  selectedDayDate: Date;
  selectedDayKey: string;
  prevDayKey: string;
  nextDayKey: string;
  monthHeading: string;
  todayKey: string;
  groupedByDay: Record<string, ParsedScheduleEvent[]>;
  prevDayEvents: ParsedScheduleEvent[];
  mobileDayEvents: ParsedScheduleEvent[];
  nextDayEvents: ParsedScheduleEvent[];
  startHour: number;
  endHour: number;
  nowInfo: { label: string; desktopTopPx: number; mobileTopPx: number } | null;
  isFetching: boolean;
  isDemo: boolean;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onPrevDay: () => void;
  onNextDay: () => void;
  onGoToday: () => void;
  onOpenSearch: () => void;
  onOpenSubscribe: () => void;
  onSelectDayIndex: (idx: number) => void;
  onSelectEvent: (id: string) => void;
}) {
  // 7-day header strip swipe (week-by-week)
  const weekSwipe = useHorizontalSwipe({
    onSwipeLeft: onNextWeek,
    onSwipeRight: onPrevWeek,
    thresholdPx: 48,
    maxDragPx: 80,
  });

  const weekSlideAnimClass =
    weekSwipe.enterFrom === "right"
      ? "animate-slide-from-right"
      : weekSwipe.enterFrom === "left"
        ? "animate-slide-from-left"
        : "";

  // 3-pane live day carousel state:
  // Center pane sits at -100% (1 viewport width).
  // Dragging updates trackRef.current.style.transform directly via requestAnimationFrame
  // without triggering 60-120 Hz React state re-renders!
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragOffsetRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const [carousel, setCarousel] = useState<{
    phase: CarouselPhase;
    targetShift: -1 | 0 | 1; // -1 => prev (0%), 0 => stay (-100%), +1 => next (-200%)
  }>({
    phase: "idle",
    targetShift: 0,
  });

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const lockedAxisRef = useRef<"x" | "y" | null>(null);
  const activeTouchIdRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);
  const pendingCommitRef = useRef<-1 | 0 | 1>(0);

  const commitSettle = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    dragOffsetRef.current = 0;
    const shift = pendingCommitRef.current;
    pendingCommitRef.current = 0;

    if (shift === -1) {
      onPrevDay();
    } else if (shift === 1) {
      onNextDay();
    }
    setCarousel({ phase: "idle", targetShift: 0 });
  }, [onPrevDay, onNextDay]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    // If a previous settle was still finishing, commit it immediately so rapid swipes feel instant
    if (pendingCommitRef.current !== 0) {
      commitSettle();
    }
    const t = e.touches[0];
    activeTouchIdRef.current = t.identifier;
    startXRef.current = t.clientX;
    startYRef.current = t.clientY;
    startTimeRef.current = Date.now();
    lockedAxisRef.current = null;
    suppressClickRef.current = false;
  }, [commitSettle]);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (activeTouchIdRef.current === null) return;
    const t = Array.from(e.touches).find(
      (touch) => touch.identifier === activeTouchIdRef.current
    );
    if (!t) return;

    const dx = t.clientX - startXRef.current;
    const dy = t.clientY - startYRef.current;

    if (lockedAxisRef.current === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        lockedAxisRef.current = "x";
        suppressClickRef.current = true;
        setCarousel((prev) =>
          prev.phase !== "dragging" ? { phase: "dragging", targetShift: 0 } : prev
        );
      } else {
        lockedAxisRef.current = "y";
        return;
      }
    }

    if (lockedAxisRef.current !== "x") return;

    const width = viewportRef.current?.clientWidth || window.innerWidth || 390;
    dragOffsetRef.current = Math.max(-width, Math.min(width, dx));

    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (trackRef.current && lockedAxisRef.current === "x") {
          trackRef.current.style.transform = `translate3d(calc(-100% + ${dragOffsetRef.current}px), 0, 0)`;
        }
      });
    }
  }, []);

  const finishCarouselTouch = useCallback(
    (endClientX?: number) => {
      if (activeTouchIdRef.current === null) return;
      const wasHorizontal = lockedAxisRef.current === "x";
      activeTouchIdRef.current = null;
      lockedAxisRef.current = null;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      if (!wasHorizontal || endClientX === undefined) {
        dragOffsetRef.current = 0;
        setCarousel((prev) =>
          prev.phase !== "idle" ? { phase: "idle", targetShift: 0 } : prev
        );
        return;
      }

      const dx = endClientX - startXRef.current;
      const elapsed = Math.max(1, Date.now() - startTimeRef.current);
      const velocity = Math.abs(dx) / elapsed;
      const width =
        viewportRef.current?.clientWidth || window.innerWidth || 390;

      const shouldChange =
        Math.abs(dx) >= width * 0.22 ||
        (Math.abs(dx) >= 24 && velocity >= 0.35);

      const targetShift: -1 | 0 | 1 = shouldChange
        ? dx < 0
          ? 1
          : -1
        : 0;

      dragOffsetRef.current = 0;
      pendingCommitRef.current = targetShift;
      setCarousel({ phase: "settling", targetShift });

      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = window.setTimeout(() => {
        commitSettle();
      }, 260);

      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    },
    [commitSettle]
  );

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      const t = Array.from(e.changedTouches).find(
        (touch) => touch.identifier === activeTouchIdRef.current
      );
      finishCarouselTouch(t?.clientX);
    },
    [finishCarouselTouch]
  );

  const handleTouchCancel = useCallback(() => {
    finishCarouselTouch(undefined);
  }, [finishCarouselTouch]);

  const handleClickCapture = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  // Compute live GPU-accelerated track transform
  const trackTransform =
    carousel.phase === "settling"
      ? carousel.targetShift === -1
        ? "translate3d(0%, 0, 0)"
        : carousel.targetShift === 1
          ? "translate3d(-200%, 0, 0)"
          : "translate3d(-100%, 0, 0)"
      : "translate3d(-100%, 0, 0)";

  const trackTransition =
    carousel.phase === "settling"
      ? "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)"
      : "none";

  return (
    <div className="flex min-h-[calc(100vh-80px)] flex-col overflow-x-hidden bg-[var(--bg-surface)]">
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

        <div className="flex items-center gap-2 text-[var(--tint-text)]">
          <button
            type="button"
            onClick={onGoToday}
            className="px-1 text-[16px] font-medium cursor-pointer"
          >
            Aujourd&apos;hui
          </button>
          <button
            type="button"
            onClick={onOpenSubscribe}
            aria-label="S'abonner au calendrier"
            className="flex h-9 w-9 items-center justify-center cursor-pointer"
          >
            <CalendarPlus className="h-[20px] w-[20px]" strokeWidth={2} />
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

      {/* 7-Day Selector Strip (swipeable horizontally to change week) */}
      <div
        role="tablist"
        aria-label="Sélection du jour"
        {...weekSwipe.handlers}
        style={{
          transform: weekSwipe.dragX
            ? `translate3d(${weekSwipe.dragX}px, 0, 0)`
            : undefined,
          transition: weekSwipe.isDragging
            ? "none"
            : "transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className={`mt-2.5 grid touch-pan-y grid-cols-7 px-3 select-none ${weekSlideAnimClass}`}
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

      {/* 3-Pane Live Swipe Carousel: [Prev Day] [Current Day] [Next Day] */}
      <div
        ref={viewportRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onClickCapture={handleClickCapture}
        className="flex flex-1 touch-pan-y overflow-hidden"
      >
        <div
          ref={trackRef}
          onTransitionEnd={(e) => {
            if (
              e.target === e.currentTarget &&
              carousel.phase === "settling"
            ) {
              commitSettle();
            }
          }}
          style={{
            transform: trackTransform,
            transition: trackTransition,
            willChange: carousel.phase !== "idle" ? "transform" : undefined,
          }}
          className="flex w-full flex-1"
        >
          {/* Pane 0: Previous Day (preloaded) */}
          <div aria-hidden="true" className="flex w-full shrink-0 flex-col">
            <DayTimelinePane
              dayKey={prevDayKey}
              todayKey={todayKey}
              events={prevDayEvents}
              startHour={startHour}
              endHour={endHour}
              nowInfo={nowInfo}
              isLoading={false}
              onSelectEvent={onSelectEvent}
            />
          </div>

          {/* Pane 1: Current Selected Day */}
          <div className="flex w-full shrink-0 flex-col">
            <DayTimelinePane
              dayKey={selectedDayKey}
              todayKey={todayKey}
              events={mobileDayEvents}
              startHour={startHour}
              endHour={endHour}
              nowInfo={nowInfo}
              isLoading={isFetching && !isDemo}
              onSelectEvent={onSelectEvent}
            />
          </div>

          {/* Pane 2: Next Day (preloaded) */}
          <div aria-hidden="true" className="flex w-full shrink-0 flex-col">
            <DayTimelinePane
              dayKey={nextDayKey}
              todayKey={todayKey}
              events={nextDayEvents}
              startHour={startHour}
              endHour={endHour}
              nowInfo={nowInfo}
              isLoading={false}
              onSelectEvent={onSelectEvent}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
