"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addDays,
  addMonths,
  endOfMonth,
  format,
  getISOWeek,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  CalendarPlus,
  Search,
  Check,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { AppShell, useShellActions } from "@/components/layout/AppShell";
import { EventDetailModal } from "@/components/agenda/EventDetailModal";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { COURSE_TYPE_STYLES } from "@/components/ui/AcademicWidgets";
import { useAuth } from "@/context/AuthContext";
import {
  CACHE_TTL,
  IsenApiError,
  fetchWithSWR,
  getCacheKey,
  getCachedEntry,
  isenApi,
} from "@/lib/isen-api";
import { getDemoAgenda } from "@/lib/demo-data";
import {
  groupEventsByDay,
  parseScheduleEvents,
  type CourseColorKey,
  type ParsedScheduleEvent,
} from "@/lib/agenda-parser";
import { downloadIcsFile } from "@/lib/ics-export";
import { useMediaQuery } from "@/lib/use-media-query";
import type { ScheduleEvent } from "@/types/isen";

const DAY_LABELS_SHORT = ["L", "M", "M", "J", "V", "S", "D"];
const START_HOUR = 8;
const END_HOUR = 19;
const DESKTOP_HOUR_HEIGHT = 56;
const MOBILE_HOUR_HEIGHT = 54;

const FILTER_TYPES: {
  key: CourseColorKey;
  code: string;
  label: string;
}[] = [
  { key: "cm", code: "CM", label: "Cours magistral" },
  { key: "td", code: "TD", label: "Travaux dirigés" },
  { key: "tp", code: "TP", label: "Travaux pratiques" },
  { key: "exam", code: "EXAM", label: "Examen" },
  { key: "projet", code: "PROJET", label: "Projet" },
  { key: "autre", code: "AUTRE", label: "Autres" },
];

function getWeekBounds(anchor: Date): {
  monday: Date;
  sunday: Date;
  startMs: number;
  endMs: number;
  days6: Date[];
  days7: Date[];
} {
  const monday = new Date(
    anchor.getFullYear(),
    anchor.getMonth(),
    anchor.getDate()
  );
  const day = monday.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  monday.setDate(monday.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const days7 = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const days6 = days7.slice(0, 6);
  return {
    monday,
    sunday,
    startMs: monday.getTime(),
    endMs: sunday.getTime(),
    days6,
    days7,
  };
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getInitialDayIndex(): number {
  const day = new Date().getDay();
  if (day === 0) return 6;
  return day - 1;
}

interface PositionedDayEvent {
  event: ParsedScheduleEvent;
  lane: number;
  totalLanes: number;
}

function layoutDayEvents(
  dayEvents: ParsedScheduleEvent[]
): PositionedDayEvent[] {
  if (dayEvents.length === 0) return [];
  const sorted = [...dayEvents].sort(
    (a, b) =>
      a.start.getTime() - b.start.getTime() || a.end.getTime() - b.end.getTime()
  );

  const items = sorted.map((ev) => {
    const startMs = ev.start.getTime();
    const endMs = Math.max(ev.end.getTime(), startMs + 30 * 60_000);
    return { ev, startMs, endMs };
  });

  const clusters: (typeof items)[] = [];
  let currentCluster: typeof items = [];
  let clusterEnd = -Infinity;

  for (const item of items) {
    if (currentCluster.length === 0 || item.startMs < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.endMs);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = item.endMs;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const positioned: PositionedDayEvent[] = [];
  for (const cluster of clusters) {
    const laneEndTimes: number[] = [];
    const assigned: { event: ParsedScheduleEvent; lane: number }[] = [];

    for (const item of cluster) {
      let lane = laneEndTimes.findIndex((endMs) => endMs <= item.startMs);
      if (lane === -1) {
        lane = laneEndTimes.length;
        laneEndTimes.push(item.endMs);
      } else {
        laneEndTimes[lane] = item.endMs;
      }
      assigned.push({ event: item.ev, lane });
    }

    const totalLanes = Math.max(1, laneEndTimes.length);
    for (const entry of assigned) {
      positioned.push({ ...entry, totalLanes });
    }
  }

  return positioned;
}

function MiniMonthCalendar({
  anchorDate,
  activeWeekMonday,
  todayKey,
  onPickDate,
}: {
  anchorDate: Date;
  activeWeekMonday: Date;
  todayKey: string;
  onPickDate: (date: Date) => void;
}) {
  const [viewMonth, setViewMonth] = useState<Date>(
    () => new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1)
  );

  const weeks = useMemo(() => {
    const monthStart = startOfMonth(viewMonth);
    const monthEnd = endOfMonth(viewMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const rows: Date[][] = [];
    let cursor = gridStart;
    while (cursor <= monthEnd || rows.length < 5) {
      const row: Date[] = [];
      for (let i = 0; i < 7; i++) {
        row.push(cursor);
        cursor = addDays(cursor, 1);
      }
      rows.push(row);
      if (rows.length >= 6) break;
    }
    return rows;
  }, [viewMonth]);

  const activeMondayKey = toDateKey(activeWeekMonday);
  const monthLabel = format(viewMonth, "MMMM yyyy", { locale: fr });
  const capitalizedMonth =
    monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

  return (
    <div>
      <div className="flex items-center justify-between px-0.5 pb-2">
        <span className="text-[14px] font-semibold text-[var(--text-primary)]">
          {capitalizedMonth}
        </span>
        <div className="flex items-center gap-0.5 text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={() => setViewMonth((m) => addMonths(m, -1))}
            aria-label="Mois précédent"
            className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-[var(--bg-fill)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMonth((m) => addMonths(m, 1))}
            aria-label="Mois suivant"
            className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-[var(--bg-fill)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 pb-1 text-center text-[12px] text-[var(--text-secondary)]">
        {DAY_LABELS_SHORT.map((lbl, i) => (
          <span key={i}>{lbl}</span>
        ))}
      </div>

      <div className="space-y-0.5">
        {weeks.map((week, rIdx) => {
          const isCurrentWeekRow = toDateKey(week[0]) === activeMondayKey;
          return (
            <div
              key={rIdx}
              className={`grid grid-cols-7 rounded-[7px] py-0.5 ${
                isCurrentWeekRow ? "bg-[var(--bg-fill)]" : ""
              }`}
            >
              {week.map((day) => {
                const key = toDateKey(day);
                const isToday = key === todayKey;
                const inMonth = day.getMonth() === viewMonth.getMonth();
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onPickDate(day)}
                    className={`mx-auto flex h-[26px] w-[26px] items-center justify-center rounded-full tabular-nums text-[12px] transition-colors cursor-pointer ${
                      isToday
                        ? "bg-[#E70021] font-semibold text-white"
                        : inMonth
                          ? "text-[var(--text-primary)] hover:bg-[var(--bg-fill-strong)]"
                          : "text-[var(--text-tertiary)]"
                    }`}
                  >
                    {day.getDate()}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AgendaInner({
  weekAnchorDate,
  setWeekAnchorDate,
  selectedDayIndex,
  setSelectedDayIndex,
  weekBounds,
  events,
  isFetching,
  isDemo,
  error,
  onRetry,
  onSelectEvent,
}: {
  weekAnchorDate: Date;
  setWeekAnchorDate: React.Dispatch<React.SetStateAction<Date>>;
  selectedDayIndex: number;
  setSelectedDayIndex: React.Dispatch<React.SetStateAction<number>>;
  weekBounds: ReturnType<typeof getWeekBounds>;
  events: ScheduleEvent[];
  isFetching: boolean;
  isDemo: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectEvent: (id: string) => void;
}) {
  const { openSearch, lastSyncLabel } = useShellActions();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [hiddenTypes, setHiddenTypes] = useState<CourseColorKey[]>([]);
  const [desktopMode, setDesktopMode] = useState<"day" | "week">("week");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const toggleType = (key: CourseColorKey) => {
    setHiddenTypes((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const allParsed = useMemo(() => parseScheduleEvents(events), [events]);

  const groupedByDay = useMemo(() => {
    const allGrouped = groupEventsByDay(events);
    if (hiddenTypes.length === 0) return allGrouped;
    const filtered: Record<string, ParsedScheduleEvent[]> = {};
    for (const [k, list] of Object.entries(allGrouped)) {
      filtered[k] = list.filter((ev) => !hiddenTypes.includes(ev.colorKey));
    }
    return filtered;
  }, [events, hiddenTypes]);

  const selectedDayDate =
    weekBounds.days7[selectedDayIndex] ?? weekBounds.days7[0];
  const selectedDayKey = toDateKey(selectedDayDate);
  const mobileDayEvents = useMemo(
    () => groupedByDay[selectedDayKey] ?? [],
    [groupedByDay, selectedDayKey]
  );

  const desktopDays =
    desktopMode === "day" ? [selectedDayDate] : weekBounds.days6;

  const { startHour, endHour } = useMemo(() => {
    let minH = START_HOUR;
    let maxH = END_HOUR;
    for (const dayDate of weekBounds.days7) {
      const dayEvents = groupedByDay[toDateKey(dayDate)] ?? [];
      for (const ev of dayEvents) {
        const sH = ev.start.getHours();
        const eMin = ev.end.getHours() * 60 + ev.end.getMinutes();
        const eH = Math.ceil(eMin / 60);
        if (sH < minH) minH = sH;
        if (eH > maxH) maxH = eH;
      }
    }
    return {
      startHour: Math.max(0, minH),
      endHour: Math.min(24, Math.max(minH + 1, maxH)),
    };
  }, [weekBounds.days7, groupedByDay]);

  const todayKey = toDateKey(new Date());

  const nowInfo = useMemo(() => {
    const now = new Date(nowMs);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (nowMin < startHour * 60 || nowMin > endHour * 60) return null;
    return {
      label: format(now, "HH:mm"),
      desktopTopPx: ((nowMin - startHour * 60) / 60) * DESKTOP_HOUR_HEIGHT,
      mobileTopPx: ((nowMin - startHour * 60) / 60) * MOBILE_HOUR_HEIGHT,
    };
  }, [nowMs, startHour, endHour]);

  const weekRangeLabel = useMemo(() => {
    const startStr = format(weekBounds.monday, "d MMM", { locale: fr });
    const endStr = format(addDays(weekBounds.monday, 5), "d MMM yyyy", {
      locale: fr,
    });
    return `${startStr} – ${endStr}`;
  }, [weekBounds.monday]);

  const monthHeading = useMemo(() => {
    const raw = format(selectedDayDate, "MMMM", { locale: fr });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [selectedDayDate]);

  const isoWeekNumber = getISOWeek(weekBounds.monday);

  const handleGoToday = () => {
    setWeekAnchorDate(new Date());
    setSelectedDayIndex(getInitialDayIndex());
  };

  const handleExportIcs = () => {
    if (allParsed.length === 0) return;
    downloadIcsFile(
      allParsed,
      `ent-isen-semaine-${isoWeekNumber}.ics`
    );
  };

  const positionedMobileEvents = useMemo(
    () => layoutDayEvents(mobileDayEvents),
    [mobileDayEvents]
  );

  return (
    <>
      {error && (
        <div
          role="alert"
          className="mx-4 mt-3 flex flex-col items-start justify-between gap-3 rounded-[12px] bg-[var(--status-danger-soft)] p-4 text-[14px] text-[var(--status-danger)] sm:flex-row sm:items-center md:mx-5"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-[10px] bg-[#E70021] px-4 py-2 text-[13px] font-semibold text-white cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Réessayer
          </button>
        </div>
      )}

      {!isDesktop ? (
      /* ==================== MOBILE VIEW (< md) ==================== */
      <div className="flex min-h-[calc(100vh-80px)] flex-col bg-[var(--bg-surface)]">
        {/* Top iOS Calendar Bar */}
        <div className="flex h-11 items-center justify-between px-4 pt-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setWeekAnchorDate((d) => addDays(d, -7))}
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
              onClick={() => setWeekAnchorDate((d) => addDays(d, 7))}
              aria-label="Semaine suivante"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--tint-text)] cursor-pointer"
            >
              <ChevronRight className="h-[22px] w-[22px]" strokeWidth={2.2} />
            </button>
          </div>

          <div className="flex items-center gap-4 text-[var(--tint-text)]">
            <button
              type="button"
              onClick={handleGoToday}
              className="text-[16px] font-medium cursor-pointer"
            >
              Aujourd&apos;hui
            </button>
            <button
              type="button"
              onClick={openSearch}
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
                onClick={() => setSelectedDayIndex(idx)}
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
                ((clampedStart - startHour * 60) / 60) * MOBILE_HOUR_HEIGHT +
                11;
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
      ) : (
      /* ==================== DESKTOP VIEW (>= md) ==================== */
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
            onPickDate={(d) => {
              setWeekAnchorDate(d);
              const dow = d.getDay();
              setSelectedDayIndex(dow === 0 ? 6 : dow - 1);
            }}
          />

          {/* Course Type Filter Checkboxes */}
          <div>
            <h2 className="mb-1.5 px-1.5 text-[12px] font-semibold text-[var(--text-secondary)]">
              Types de cours
            </h2>
            <div className="space-y-0.5">
              {FILTER_TYPES.map((t) => {
                const checked = !hiddenTypes.includes(t.key);
                const st = COURSE_TYPE_STYLES[t.key];
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleType(t.key)}
                    className="flex h-8 w-full items-center gap-2.5 rounded-[7px] px-1.5 text-left text-[13px] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    <span
                      style={{
                        borderColor: st.hex,
                        backgroundColor: checked ? st.hex : "transparent",
                      }}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] text-white"
                    >
                      {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="flex-1 truncate">{t.label}</span>
                    <span className="text-[12px] text-[var(--text-secondary)]">
                      {t.code}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-1.5 text-[13px] leading-[1.5] text-[var(--text-secondary)]">
            <p>{lastSyncLabel}.</p>
            <button
              type="button"
              onClick={handleExportIcs}
              disabled={allParsed.length === 0}
              className="mt-0.5 font-medium text-[var(--tint-text)] hover:underline disabled:opacity-40 cursor-pointer"
            >
              Exporter en .ics
            </button>
          </div>
        </aside>

        {/* Desktop Main Calendar Grid */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Desktop Toolbar */}
          <div className="flex flex-wrap items-center gap-2.5 border-b border-[var(--border-desktop)] px-5 py-3">
            <button
              type="button"
              onClick={handleGoToday}
              className="inline-flex h-[34px] items-center rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              Aujourd&apos;hui
            </button>
            <div className="flex items-center">
              <button
                type="button"
                onClick={() =>
                  setWeekAnchorDate((d) =>
                    addDays(d, desktopMode === "day" ? -1 : -7)
                  )
                }
                aria-label="Semaine précédente"
                className="flex h-[34px] w-8 items-center justify-center rounded-[8px] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setWeekAnchorDate((d) =>
                    addDays(d, desktopMode === "day" ? 1 : 7)
                  )
                }
                aria-label="Semaine suivante"
                className="flex h-[34px] w-8 items-center justify-center rounded-[8px] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <h1 className="text-[20px] font-bold text-[var(--text-primary)]">
              {desktopMode === "day"
                ? format(selectedDayDate, "EEEE d MMMM yyyy", { locale: fr })
                : weekRangeLabel}
            </h1>
            <span className="text-[13px] text-[var(--text-secondary)] tabular-nums">
              Semaine {isoWeekNumber}
            </span>

            <div className="ml-auto flex items-center gap-2.5">
              <SegmentedControl
                size="sm"
                ariaLabel="Mode d'affichage de l'agenda"
                value={desktopMode}
                onChange={setDesktopMode}
                options={[
                  { value: "day", label: "Jour" },
                  { value: "week", label: "Semaine" },
                ]}
                className="w-[172px]"
              />
              <button
                type="button"
                onClick={handleExportIcs}
                disabled={allParsed.length === 0}
                className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
              >
                <CalendarPlus className="h-4 w-4" />
                <span>Exporter</span>
              </button>
            </div>
          </div>

          {/* Empty Week Banner */}
          {!isFetching && events.length === 0 && (
            <div className="flex items-center justify-center gap-2 border-b border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-4 py-3 text-[14px] text-[var(--text-secondary)]">
              <Calendar className="h-4 w-4 shrink-0" />
              <span>Aucun cours prévu cette semaine.</span>
            </div>
          )}

          {/* Column Headers + Time Grid */}
          <div className="flex-1 overflow-x-auto">
            <div className="min-w-[620px]">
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
                        className={`text-[12px] font-semibold ${
                          isToday
                            ? "text-[var(--tint-text)]"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {shortDay}
                      </span>
                      <span
                        className={`tabular-nums text-[20px] ${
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
                      className="tabular-nums absolute right-2 text-[12px] text-[var(--text-secondary)]"
                    >
                      {String(hour).padStart(2, "0")}:00
                    </span>
                  ))}
                  {nowInfo &&
                    desktopDays.some((d) => toDateKey(d) === todayKey) && (
                      <span
                        style={{ top: `${nowInfo.desktopTopPx + 1}px` }}
                        className="tabular-nums absolute right-1.5 z-20 bg-[var(--bg-desktop)] px-0.5 text-[12px] font-semibold text-[var(--tint-text)]"
                      >
                        {nowInfo.label}
                      </span>
                    )}
                </div>

                {/* Day Columns */}
                {desktopDays.map((dayDate) => {
                  const key = toDateKey(dayDate);
                  const isToday = key === todayKey;
                  const dayEvents = groupedByDay[key] ?? [];
                  const positionedEvents = layoutDayEvents(dayEvents);

                  return (
                    <div
                      key={key}
                      className={`relative border-l border-[var(--border-desktop)] ${
                        isToday ? "bg-[#FFFBFB] dark:bg-[#E70021]/[0.04]" : ""
                      }`}
                    >
                      {/* Live Current Time Line */}
                      {isToday && nowInfo && (
                        <>
                          <span
                            aria-hidden="true"
                            style={{ top: `${nowInfo.desktopTopPx + 8}px` }}
                            className="pointer-events-none absolute -left-1 right-0 z-20 h-[2px] bg-[#E70021]"
                          />
                          <span
                            aria-hidden="true"
                            style={{ top: `${nowInfo.desktopTopPx + 4}px` }}
                            className="pointer-events-none absolute -left-[5px] z-20 h-2.5 w-2.5 rounded-full bg-[#E70021]"
                          />
                        </>
                      )}

                      {/* Event Cards */}
                      {positionedEvents.map(
                        ({ event: ev, lane, totalLanes }) => {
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
                              <span className="line-clamp-2 text-[13px] font-semibold leading-[1.3]">
                                {ev.courseName}
                              </span>
                              {heightPx >= 46 && (
                                <span className="truncate text-[12px] leading-[1.35] opacity-90 tabular-nums">
                                  {ev.startTime} – {ev.endTime}
                                </span>
                              )}
                              {heightPx >= 64 && (
                                <span className="truncate text-[11px] font-medium leading-[1.35] opacity-90">
                                  {[ev.type, ev.room].filter(Boolean).join(" · ")}
                                </span>
                              )}
                            </button>
                          );
                        }
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
      )}
    </>
  );
}

export default function AgendaPage() {
  const {
    token,
    isDemo,
    isAuthenticated,
    isLoading,
    lastUpdated,
    handleAuthError,
  } = useAuth();

  const [weekAnchorDate, setWeekAnchorDate] = useState<Date>(() => new Date());
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(() =>
    getInitialDayIndex()
  );
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const [fetchedEvents, setFetchedEvents] = useState<ScheduleEvent[]>([]);
  const [isFetching, setIsFetching] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forceTick, setForceTick] = useState(0);
  const forceRefreshRef = useRef(false);

  const weekBounds = useMemo(
    () => getWeekBounds(weekAnchorDate),
    [weekAnchorDate]
  );

  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;

    const shouldForce = forceRefreshRef.current;
    forceRefreshRef.current = false;

    let cancelled = false;
    const load = async () => {
      const cacheKey = getCacheKey(
        `agenda_${weekBounds.startMs}_${weekBounds.endMs}`
      );
      const cached = !shouldForce
        ? getCachedEntry<ScheduleEvent[]>(cacheKey)
        : null;

      if (cached) {
        setFetchedEvents(cached.data);
        setIsFetching(false);
      } else {
        setIsFetching(true);
      }
      setIsRevalidating(false);
      setError(null);

      try {
        const res = await fetchWithSWR(
          cacheKey,
          CACHE_TTL.AGENDA,
          () => isenApi.getAgenda(token, weekBounds.startMs, weekBounds.endMs),
          {
            forceRefresh: shouldForce,
            onRevalidate: ({ data, changed }) => {
              if (!cancelled && changed) {
                setFetchedEvents(data);
              }
            },
            onRevalidateError: (err) => {
              if (!cancelled) {
                handleAuthError(err);
              }
            },
          }
        );
        if (!cancelled) {
          if (!cached) {
            setFetchedEvents(res.data);
          }
          if (res.isRevalidating && res.revalidationPromise) {
            setIsRevalidating(true);
            void res.revalidationPromise.finally(() => {
              if (!cancelled) {
                setIsRevalidating(false);
              }
            });
          }
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled && !cached) {
          setError(
            err instanceof IsenApiError
              ? err.message
              : "Impossible de charger l'emploi du temps."
          );
        }
      } finally {
        if (!cancelled) {
          setIsFetching(false);
          setIsRefreshing(false);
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
    weekBounds.startMs,
    weekBounds.endMs,
    lastUpdated.agenda,
    forceTick,
    handleAuthError,
  ]);

  const handleRefreshWeek = useCallback(async () => {
    if (isDemo) return;
    forceRefreshRef.current = true;
    setIsRefreshing(true);
    setForceTick((t) => t + 1);
  }, [isDemo]);

  const events = useMemo(() => {
    if (isDemo) {
      return getDemoAgenda(weekAnchorDate);
    }
    return fetchedEvents;
  }, [isDemo, weekAnchorDate, fetchedEvents]);

  const groupedByDay = useMemo(() => groupEventsByDay(events), [events]);

  const selectedEvent = useMemo<ParsedScheduleEvent | null>(() => {
    if (!selectedEventId) return null;
    for (const list of Object.values(groupedByDay)) {
      const match = list.find((ev) => ev.id === selectedEventId);
      if (match) return match;
    }
    return null;
  }, [groupedByDay, selectedEventId]);

  return (
    <AppShell
      title="Agenda"
      onRefresh={handleRefreshWeek}
      isRefreshing={isRefreshing || isRevalidating}
      fullBleedDesktop
    >
      <AgendaInner
        weekAnchorDate={weekAnchorDate}
        setWeekAnchorDate={setWeekAnchorDate}
        selectedDayIndex={selectedDayIndex}
        setSelectedDayIndex={setSelectedDayIndex}
        weekBounds={weekBounds}
        events={events}
        isFetching={isFetching}
        isDemo={isDemo}
        error={error}
        onRetry={() => {
          forceRefreshRef.current = true;
          setForceTick((t) => t + 1);
        }}
        onSelectEvent={(id) => setSelectedEventId(id)}
      />

      <EventDetailModal
        eventId={selectedEventId}
        referenceDate={weekAnchorDate}
        weekBounds={{ startMs: weekBounds.startMs, endMs: weekBounds.endMs }}
        fallbackEvent={selectedEvent}
        onClose={() => setSelectedEventId(null)}
      />
    </AppShell>
  );
}
