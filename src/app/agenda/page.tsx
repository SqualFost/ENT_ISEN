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
import { useAuth } from "@/context/AuthContext";
import {
  CACHE_TTL,
  IsenApiError,
  fetchWithCache,
  getCacheKey,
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
const HOUR_HEIGHT_PX = 60;

const COURSE_STYLES: Record<
  CourseColorKey,
  { card: string; badge: string; border: string }
> = {
  cm: {
    card: "bg-[#26264c]/10 hover:bg-[#26264c]/15 text-[#26264c] dark:bg-[#80b8d3]/15 dark:hover:bg-[#80b8d3]/22 dark:text-[#e6f2f8]",
    badge: "bg-[#26264c] text-white dark:bg-[#80b8d3] dark:text-[#0f1120]",
    border: "border-l-[#26264c] dark:border-l-[#80b8d3]",
  },
  td: {
    card: "bg-sky-500/10 hover:bg-sky-500/16 text-sky-950 dark:bg-sky-400/15 dark:hover:bg-sky-400/22 dark:text-sky-100",
    badge: "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950",
    border: "border-l-sky-600 dark:border-l-sky-400",
  },
  tp: {
    card: "bg-emerald-500/10 hover:bg-emerald-500/16 text-emerald-950 dark:bg-emerald-400/15 dark:hover:bg-emerald-400/22 dark:text-emerald-100",
    badge: "bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950",
    border: "border-l-emerald-600 dark:border-l-emerald-400",
  },
  exam: {
    card: "bg-[#e70021]/10 hover:bg-[#e70021]/16 text-red-950 dark:bg-[#ff3b52]/18 dark:hover:bg-[#ff3b52]/25 dark:text-red-100",
    badge: "bg-[#e70021] text-white dark:bg-[#ff3b52] dark:text-white",
    border: "border-l-[#e70021] dark:border-l-[#ff3b52]",
  },
  projet: {
    card: "bg-amber-500/12 hover:bg-amber-500/18 text-amber-950 dark:bg-amber-400/15 dark:hover:bg-amber-400/22 dark:text-amber-100",
    badge: "bg-amber-600 text-white dark:bg-amber-400 dark:text-slate-950",
    border: "border-l-amber-600 dark:border-l-amber-400",
  },
  autre: {
    card: "bg-slate-500/10 hover:bg-slate-500/16 text-slate-900 dark:bg-slate-400/15 dark:hover:bg-slate-400/22 dark:text-slate-100",
    badge: "bg-slate-600 text-white dark:bg-slate-400 dark:text-slate-950",
    border: "border-l-slate-500 dark:border-l-slate-400",
  },
};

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
  if (day === 0) return 0; // Sunday -> Monday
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

  // Partition into connected overlap clusters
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
      setIsFetching(true);
      setError(null);
      try {
        const res = await fetchWithCache(
          getCacheKey(`agenda_${weekBounds.startMs}_${weekBounds.endMs}`),
          CACHE_TTL.AGENDA,
          () => isenApi.getAgenda(token, weekBounds.startMs, weekBounds.endMs),
          shouldForce
        );
        if (!cancelled) {
          setFetchedEvents(res.data);
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled) {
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

  const saturdayHasEvents = useMemo(() => {
    const satKey = toDateKey(weekBounds.days[5]);
    return (groupedByDay[satKey]?.length ?? 0) > 0;
  }, [groupedByDay, weekBounds.days]);

  const desktopDays = useMemo(
    () => (saturdayHasEvents ? weekBounds.days : weekBounds.days.slice(0, 5)),
    [saturdayHasEvents, weekBounds.days]
  );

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

  const selectedDayDate = weekBounds.days[selectedDayIndex] ?? weekBounds.days[0];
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

  return (
    <AppShell
      title="Agenda"
      onRefresh={handleRefreshWeek}
      isRefreshing={isRefreshing}
    >
      <div className="space-y-4">
        {/* Week Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 shadow-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setWeekAnchorDate((d) => addDays(d, -7))}
              aria-label="Semaine précédente"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] transition-colors hover:bg-[var(--border-subtle)]/40 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setWeekAnchorDate(new Date());
                setSelectedDayIndex(getInitialDayIndex());
              }}
              className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--border-subtle)]/40 cursor-pointer"
            >
              Aujourd&apos;hui
            </button>
            <button
              type="button"
              onClick={() => setWeekAnchorDate((d) => addDays(d, 7))}
              aria-label="Semaine suivante"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] transition-colors hover:bg-[var(--border-subtle)]/40 cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <p className="font-display text-sm font-bold text-[var(--text-primary)] sm:text-base">
            {weekRangeLabel}
          </p>
        </div>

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
              onClick={() => {
                forceRefreshRef.current = true;
                setForceTick((t) => t + 1);
              }}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#e70021] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b4001a] cursor-pointer"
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
            className="grid grid-cols-6 gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5"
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
                  className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl px-1 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#26264c] text-white dark:bg-[#e70021]"
                      : isToday
                        ? "bg-[#e70021]/10 text-[#e70021] dark:text-[#ff3b52]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-page)]"
                  }`}
                >
                  <span>{DAY_LABELS_SHORT[idx]}</span>
                  <span className="mt-0.5 text-sm font-bold tabular-nums">
                    {dayDate.getDate()}
                  </span>
                  <span
                    className={`mt-0.5 h-1 w-1 rounded-full ${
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
            <h2 className="font-display text-sm font-bold capitalize text-[var(--text-secondary)]">
              {format(selectedDayDate, "EEEE d MMMM", { locale: fr })}
            </h2>

            {isFetching && !isDemo ? (
              <div className="space-y-3">
                <div className="h-24 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
                <div className="h-24 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
              </div>
            ) : mobileDayEvents.length > 0 ? (
              <div className="space-y-3">
                {mobileDayEvents.map((ev) => {
                  const style = COURSE_STYLES[ev.colorKey];
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEventId(ev.id)}
                      className={`w-full rounded-2xl border border-[var(--border-subtle)] border-l-4 ${style.border} bg-[var(--bg-surface)] p-4 text-left shadow-xs transition-shadow hover:shadow-md cursor-pointer`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${style.badge}`}
                        >
                          {ev.type}
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                          {ev.startTime} – {ev.endTime}
                        </span>
                      </div>
                      <p className="mt-2 font-display text-base font-bold text-[var(--text-primary)]">
                        {ev.courseName}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                        {ev.room && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {ev.room}
                          </span>
                        )}
                        {ev.teacher && (
                          <span className="inline-flex items-center gap-1">
                            <User className="h-3.5 w-3.5" />
                            {ev.teacher}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
                <Calendar className="h-5 w-5" />
                <span>Aucun cours prévu ce jour.</span>
              </div>
            )}
          </div>
        </div>

        {/* Desktop View (>= md): Weekly Time Grid (8h - 19h) */}
        <div className="hidden md:block overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs">
          {/* Column Headers */}
          <div
            className="grid border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/70"
            style={{
              gridTemplateColumns: `64px repeat(${desktopDays.length}, minmax(0, 1fr))`,
            }}
          >
            <div className="border-r border-[var(--border-subtle)] p-3 text-center text-xs font-semibold text-[var(--text-secondary)]">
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
                  <p className="text-xs font-semibold uppercase text-[var(--text-secondary)]">
                    {format(dayDate, "EEEE", { locale: fr })}
                  </p>
                  <p
                    className={`mt-0.5 font-display text-base font-bold tabular-nums ${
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
            <div className="flex items-center justify-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/50 px-4 py-4 text-sm text-[var(--text-secondary)]">
              <Calendar className="h-4 w-4 shrink-0" />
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
            <div className="relative border-r border-[var(--border-subtle)] bg-[var(--bg-page)]/40">
              {Array.from(
                { length: endHour - startHour + 1 },
                (_, i) => startHour + i
              ).map((hour, i) => (
                <div
                  key={hour}
                  className="absolute inset-x-0 flex -translate-y-2.5 justify-center text-[11px] font-medium tabular-nums text-[var(--text-secondary)]"
                  style={{
                    top: `${i * HOUR_HEIGHT_PX}px`,
                    display: i === 0 ? "none" : undefined,
                  }}
                >
                  {String(hour).padStart(2, "0")}:00
                </div>
              ))}
            </div>

            {/* Day Columns */}
            {desktopDays.map((dayDate) => {
              const key = toDateKey(dayDate);
              const dayEvents = groupedByDay[key] ?? [];
              const positionedEvents = layoutDayEvents(dayEvents);
              return (
                <div
                  key={key}
                  className="relative border-r border-[var(--border-subtle)] last:border-r-0"
                >
                  {/* Hour Horizontal Lines */}
                  {Array.from(
                    { length: endHour - startHour },
                    (_, i) => i
                  ).map((i) => (
                    <div
                      key={i}
                      className="pointer-events-none absolute inset-x-0 border-b border-[var(--border-subtle)]/70"
                      style={{
                        top: `${i * HOUR_HEIGHT_PX}px`,
                        height: `${HOUR_HEIGHT_PX}px`,
                      }}
                    />
                  ))}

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
                    const style = COURSE_STYLES[ev.colorKey];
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
                        className={`absolute z-10 flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] border-l-4 ${style.border} ${style.card} p-2 text-left shadow-xs transition-all hover:z-20 hover:shadow-md cursor-pointer`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${style.badge}`}
                          >
                            {ev.type}
                          </span>
                          <span className="truncate text-[11px] font-semibold tabular-nums opacity-85">
                            {ev.startTime}–{ev.endTime}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs font-bold leading-tight">
                          {ev.courseName}
                        </p>
                        {heightPx >= 68 && (ev.room || ev.teacher) && (
                          <p className="mt-auto truncate text-[11px] opacity-80">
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
        onClose={() => setSelectedEventId(null)}
      />
    </AppShell>
  );
}
