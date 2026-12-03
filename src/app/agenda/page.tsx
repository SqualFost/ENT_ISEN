"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDays, format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  MapPin,
  User,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EventDetailModal } from "@/components/agenda/EventDetailModal";
import {
  COURSE_TYPE_STYLES,
  CourseTypeBadge,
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
import { getDemoAgenda } from "@/lib/demo-data";
import {
  groupEventsByDay,
  type CourseColorKey,
  type ParsedScheduleEvent,
} from "@/lib/agenda-parser";
import type { ScheduleEvent } from "@/types/isen";

const DAY_LABELS_SHORT = ["L", "M", "M", "J", "V", "S"];
const START_HOUR = 8;
const END_HOUR = 19;
const HOUR_HEIGHT_PX = 62;

const LEGEND_TYPES: { key: CourseColorKey; label: string }[] = [
  { key: "cm", label: "CM" },
  { key: "td", label: "TD" },
  { key: "tp", label: "TP" },
  { key: "exam", label: "EXAM" },
  { key: "projet", label: "PROJET" },
];

function getWeekBounds(anchor: Date): {
  monday: Date;
  sunday: Date;
  startMs: number;
  endMs: number;
  days: Date[];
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

  const days = Array.from({ length: 6 }, (_, i) => addDays(monday, i));
  return {
    monday,
    sunday,
    startMs: monday.getTime(),
    endMs: sunday.getTime(),
    days,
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
  if (day === 0) return 0;
  return Math.min(day - 1, 5);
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

  const desktopDays = weekBounds.days;

  const { startHour, endHour } = useMemo(() => {
    let minH = START_HOUR;
    let maxH = END_HOUR;
    for (const dayDate of desktopDays) {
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
  }, [desktopDays, groupedByDay]);

  const selectedDayDate =
    weekBounds.days[selectedDayIndex] ?? weekBounds.days[0];
  const selectedDayKey = toDateKey(selectedDayDate);
  const mobileDayEvents: ParsedScheduleEvent[] =
    groupedByDay[selectedDayKey] ?? [];

  const weekRangeLabel = useMemo(() => {
    const startStr = format(weekBounds.monday, "d MMM", { locale: fr });
    const endStr = format(addDays(weekBounds.monday, 5), "d MMM yyyy", {
      locale: fr,
    });
    return `${startStr} – ${endStr}`;
  }, [weekBounds.monday]);

  const todayKey = toDateKey(new Date());

  const nowIndicator = useMemo(() => {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (nowMin < startHour * 60 || nowMin > endHour * 60) return null;
    const topPx = ((nowMin - startHour * 60) / 60) * HOUR_HEIGHT_PX;
    return { topPx, label: format(now, "HH:mm") };
  }, [startHour, endHour]);

  return (
    <AppShell
      title="Agenda"
      onRefresh={handleRefreshWeek}
      isRefreshing={isRefreshing || isRevalidating}
    >
      <div className="space-y-4">
        {/* Week Navigation Bar */}
        <div className="surface-card flex flex-col items-center gap-2.5 rounded-2xl px-4 py-3 md:flex-row md:items-center md:justify-between md:gap-3">
          <div className="flex w-full items-center gap-2 md:w-auto md:gap-1.5">
            <button
              type="button"
              onClick={() => setWeekAnchorDate((d) => addDays(d, -7))}
              aria-label="Semaine précédente"
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setWeekAnchorDate(new Date());
                setSelectedDayIndex(getInitialDayIndex());
              }}
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] md:flex-none sm:text-sm cursor-pointer"
            >
              Aujourd&apos;hui
            </button>
            <button
              type="button"
              onClick={() => setWeekAnchorDate((d) => addDays(d, 7))}
              aria-label="Semaine suivante"
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-4">
            <div className="hidden items-center gap-3 lg:flex">
              {LEGEND_TYPES.map((t) => (
                <span
                  key={t.key}
                  className="mono-num inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  <span
                    className={`h-2 w-2 rounded-full ${COURSE_TYPE_STYLES[t.key].dot}`}
                  />
                  {t.label}
                </span>
              ))}
            </div>
            <p className="text-center font-display text-sm font-bold text-[var(--text-primary)] sm:text-base">
              {weekRangeLabel}
            </p>
          </div>
        </div>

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
              onClick={() => {
                forceRefreshRef.current = true;
                setForceTick((t) => t + 1);
              }}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg bg-[#e70021] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b4001a] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Réessayer
            </button>
          </div>
        )}

        {/* Mobile View (< md): Day Selector + Vertical Course List */}
        <div className="space-y-4 md:hidden">
          <div
            role="tablist"
            aria-label="Sélection du jour"
            className="surface-card grid grid-cols-6 gap-1.5 rounded-2xl p-1.5"
          >
            {weekBounds.days.map((dayDate, idx) => {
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
                  onClick={() => setSelectedDayIndex(idx)}
                  className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl px-1 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#1e2042] text-white dark:bg-[#e70021]"
                      : isToday
                        ? "bg-[#e70021]/10 text-[#e70021] dark:text-[#ff3b52]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  <span className="text-[11px]">{DAY_LABELS_SHORT[idx]}</span>
                  <span className="mono-num mt-0.5 text-sm font-bold">
                    {dayDate.getDate()}
                  </span>
                  <span
                    className={`mt-1 h-1 w-1 rounded-full ${
                      hasEvents
                        ? isSelected
                          ? "bg-[#80b8d3]"
                          : "bg-[#e70021]"
                        : "bg-transparent"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold capitalize text-[var(--text-secondary)]">
                {format(selectedDayDate, "EEEE d MMMM", { locale: fr })}
              </h2>
              <span className="mono-num text-xs text-[var(--text-muted)]">
                {mobileDayEvents.length} cours
              </span>
            </div>

            {isFetching && !isDemo ? (
              <div className="space-y-3">
                <div className="h-24 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
                <div className="h-24 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
              </div>
            ) : mobileDayEvents.length > 0 ? (
              <div className="space-y-3">
                {mobileDayEvents.map((ev) => {
                  const style = COURSE_TYPE_STYLES[ev.colorKey];
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEventId(ev.id)}
                      className={`surface-card w-full rounded-2xl border-l-4 ${style.border} p-4 text-left transition-shadow hover:shadow-md cursor-pointer`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <CourseTypeBadge type={ev.type} colorKey={ev.colorKey} />
                        <span className="mono-num text-xs font-semibold text-[var(--text-primary)]">
                          {ev.startTime} – {ev.endTime}
                        </span>
                      </div>
                      <p className="mt-2 font-display text-base font-bold text-[var(--text-primary)] [overflow-wrap:anywhere]">
                        {ev.courseName}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                        {ev.room && (
                          <span className="inline-flex items-center gap-1 [overflow-wrap:anywhere]">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#e70021] dark:text-[#ff3b52]" />
                            {ev.room}
                          </span>
                        )}
                        {ev.teacher && (
                          <span className="inline-flex items-center gap-1 [overflow-wrap:anywhere]">
                            <User className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                            {ev.teacher}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="surface-card flex flex-col items-center justify-center gap-2 rounded-2xl p-8 text-center text-sm text-[var(--text-secondary)]">
                <Calendar className="h-5 w-5 text-[var(--text-muted)]" />
                <span>Aucun cours prévu ce jour.</span>
              </div>
            )}
          </div>
        </div>

        {/* Desktop View (>= md): Weekly Time Grid */}
        <div className="surface-card hidden overflow-hidden rounded-2xl md:block">
          {/* Column Headers */}
          <div
            className="grid border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
            style={{
              gridTemplateColumns: `64px repeat(${desktopDays.length}, minmax(0, 1fr))`,
            }}
          >
            <div className="flex items-center justify-center border-r border-[var(--border-subtle)] p-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Heure
            </div>
            {desktopDays.map((dayDate) => {
              const key = toDateKey(dayDate);
              const isToday = key === todayKey;
              return (
                <div
                  key={key}
                  className={`border-r border-[var(--border-subtle)] last:border-r-0 px-3 py-2.5 text-center ${
                    isToday ? "bg-[#e70021]/8" : ""
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    {format(dayDate, "EEEE", { locale: fr })}
                  </p>
                  <p
                    className={`mono-num mt-0.5 text-base font-bold ${
                      isToday
                        ? "text-[#e70021] dark:text-[#ff3b52]"
                        : "text-[var(--text-primary)]"
                    }`}
                  >
                    {format(dayDate, "d MMM", { locale: fr })}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Empty State Banner */}
          {!isFetching && events.length === 0 && (
            <div className="flex items-center justify-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-4 py-4 text-sm text-[var(--text-secondary)]">
              <Calendar className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <span>Aucun cours prévu cette semaine.</span>
            </div>
          )}

          {/* Grid Body */}
          <div
            className="relative grid"
            style={{
              gridTemplateColumns: `64px repeat(${desktopDays.length}, minmax(0, 1fr))`,
              height: `${(endHour - startHour) * HOUR_HEIGHT_PX}px`,
            }}
          >
            {/* Time Axis */}
            <div className="relative border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60">
              {Array.from(
                { length: endHour - startHour + 1 },
                (_, i) => startHour + i
              ).map((hour, i, arr) => {
                const isFirst = i === 0;
                const isLast = i === arr.length - 1;
                return (
                  <div
                    key={hour}
                    className={`mono-num absolute inset-x-0 flex justify-center text-[11px] font-medium text-[var(--text-muted)] ${
                      isFirst || isLast ? "" : "-translate-y-1/2"
                    }`}
                    style={
                      isFirst
                        ? { top: "4px" }
                        : isLast
                          ? { bottom: "4px" }
                          : { top: `${i * HOUR_HEIGHT_PX}px` }
                    }
                  >
                    {String(hour).padStart(2, "0")}:00
                  </div>
                );
              })}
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
                  className={`relative border-r border-[var(--border-subtle)] last:border-r-0 ${
                    isToday ? "bg-[#e70021]/[0.02]" : ""
                  }`}
                >
                  {/* Hour Horizontal Lines */}
                  {Array.from(
                    { length: endHour - startHour },
                    (_, i) => i
                  ).map((i) => (
                    <div
                      key={i}
                      className="pointer-events-none absolute inset-x-0 border-b border-[var(--border-subtle)]/75"
                      style={{
                        top: `${i * HOUR_HEIGHT_PX}px`,
                        height: `${HOUR_HEIGHT_PX}px`,
                      }}
                    />
                  ))}

                  {/* Live Current Time Line */}
                  {isToday && nowIndicator && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 z-30 flex items-center"
                      style={{ top: `${nowIndicator.topPx}px` }}
                    >
                      <span className="-ml-1 h-2 w-2 rounded-full bg-[#e70021] dark:bg-[#ff3b52]" />
                      <div className="h-[1.5px] flex-1 bg-[#e70021] dark:bg-[#ff3b52]" />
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
                      ((clampedStart - startHour * 60) / 60) * HOUR_HEIGHT_PX;
                    const heightPx =
                      ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT_PX;
                    const style = COURSE_TYPE_STYLES[ev.colorKey];
                    const widthPct = 100 / totalLanes;
                    const leftPct = lane * widthPct;

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelectedEventId(ev.id)}
                        style={{
                          top: `${topPx + 2}px`,
                          height: `${Math.max(heightPx - 4, 34)}px`,
                          left: `calc(${leftPct}% + 4px)`,
                          width: `calc(${widthPct}% - 8px)`,
                        }}
                        className={`absolute z-10 flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] border-l-[3px] ${style.border} ${style.cardBg} p-2 text-left shadow-xs transition-all hover:z-20 hover:shadow-md cursor-pointer`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <CourseTypeBadge
                            type={ev.type}
                            colorKey={ev.colorKey}
                            className="px-1 py-0 text-[10px]"
                          />
                          <span className="mono-num truncate text-[10px] font-semibold opacity-80">
                            {ev.startTime}–{ev.endTime}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 font-display text-xs font-bold leading-tight">
                          {ev.courseName}
                        </p>
                        {heightPx >= 72 && (ev.room || ev.teacher) && (
                          <p className="mt-auto truncate text-[11px] opacity-75">
                            {[ev.room, ev.teacher].filter(Boolean).join(" · ")}
                          </p>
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
