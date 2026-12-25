"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { addDays, format, getISOWeek } from "date-fns";
import { fr } from "date-fns/locale";
import { AppShell, useShellActions } from "@/components/layout/AppShell";
import { ApiErrorBanner } from "@/components/ui/ApiErrorBanner";
import { MobileAgendaView } from "@/components/agenda/MobileAgendaView";
import { DesktopAgendaView } from "@/components/agenda/DesktopAgendaView";

const EventDetailModal = dynamic(
  () =>
    import("@/components/agenda/EventDetailModal").then(
      (m) => m.EventDetailModal
    ),
  { ssr: false }
);

const CalendarSubscribeModal = dynamic(
  () =>
    import("@/components/agenda/CalendarSubscribeModal").then(
      (m) => m.CalendarSubscribeModal
    ),
  { ssr: false }
);
import {
  DESKTOP_HOUR_HEIGHT,
  END_HOUR,
  MOBILE_HOUR_HEIGHT,
  START_HOUR,
  getInitialDayIndex,
  getWeekBounds,
  toDateKey,
  type WeekBounds,
} from "@/components/agenda/agenda-layout";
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

function AgendaInner({
  weekAnchorDate,
  setWeekAnchorDate,
  selectedDayIndex,
  setSelectedDayIndex,
  weekBounds,
  events,
  prevWeekEvents,
  nextWeekEvents,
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
  weekBounds: WeekBounds;
  events: ScheduleEvent[];
  prevWeekEvents: ScheduleEvent[];
  nextWeekEvents: ScheduleEvent[];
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

  const filterGrouped = useCallback(
    (source: ScheduleEvent[]) => {
      const allGrouped = groupEventsByDay(source);
      if (hiddenTypes.length === 0) return allGrouped;
      const filtered: Record<string, ParsedScheduleEvent[]> = {};
      for (const [k, list] of Object.entries(allGrouped)) {
        filtered[k] = list.filter((ev) => !hiddenTypes.includes(ev.colorKey));
      }
      return filtered;
    },
    [hiddenTypes]
  );

  const groupedByDay = useMemo(
    () => filterGrouped(events),
    [events, filterGrouped]
  );
  const prevWeekGrouped = useMemo(
    () => filterGrouped(prevWeekEvents),
    [prevWeekEvents, filterGrouped]
  );
  const nextWeekGrouped = useMemo(
    () => filterGrouped(nextWeekEvents),
    [nextWeekEvents, filterGrouped]
  );

  const selectedDayDate =
    weekBounds.days7[selectedDayIndex] ?? weekBounds.days7[0];
  const prevDayDate = useMemo(
    () => addDays(selectedDayDate, -1),
    [selectedDayDate]
  );
  const nextDayDate = useMemo(
    () => addDays(selectedDayDate, 1),
    [selectedDayDate]
  );

  const selectedDayKey = toDateKey(selectedDayDate);
  const prevDayKey = toDateKey(prevDayDate);
  const nextDayKey = toDateKey(nextDayDate);

  const mobileDayEvents = useMemo(
    () => groupedByDay[selectedDayKey] ?? [],
    [groupedByDay, selectedDayKey]
  );
  const prevDayEvents = useMemo(
    () =>
      selectedDayIndex > 0
        ? (groupedByDay[prevDayKey] ?? [])
        : (prevWeekGrouped[prevDayKey] ?? []),
    [selectedDayIndex, groupedByDay, prevWeekGrouped, prevDayKey]
  );
  const nextDayEvents = useMemo(
    () =>
      selectedDayIndex < 6
        ? (groupedByDay[nextDayKey] ?? [])
        : (nextWeekGrouped[nextDayKey] ?? []),
    [selectedDayIndex, groupedByDay, nextWeekGrouped, nextDayKey]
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

  const handlePrevDay = useCallback(() => {
    if (selectedDayIndex > 0) {
      setSelectedDayIndex((i) => i - 1);
    } else {
      setWeekAnchorDate((d) => addDays(d, -7));
      setSelectedDayIndex(6);
    }
  }, [selectedDayIndex, setSelectedDayIndex, setWeekAnchorDate]);

  const handleNextDay = useCallback(() => {
    if (selectedDayIndex < 6) {
      setSelectedDayIndex((i) => i + 1);
    } else {
      setWeekAnchorDate((d) => addDays(d, 7));
      setSelectedDayIndex(0);
    }
  }, [selectedDayIndex, setSelectedDayIndex, setWeekAnchorDate]);

  const [subscribeOpen, setSubscribeOpen] = useState(false);

  const handleExportIcs = () => {
    if (allParsed.length === 0) return;
    downloadIcsFile(allParsed, `ent-isen-semaine-${isoWeekNumber}.ics`);
  };

  return (
    <>
      {error && (
        <ApiErrorBanner
          message={error}
          onRetry={onRetry}
          className="mx-4 mt-3 md:mx-5"
        />
      )}

      {!isDesktop ? (
        <MobileAgendaView
          weekBounds={weekBounds}
          selectedDayIndex={selectedDayIndex}
          selectedDayDate={selectedDayDate}
          selectedDayKey={selectedDayKey}
          prevDayKey={prevDayKey}
          nextDayKey={nextDayKey}
          monthHeading={monthHeading}
          todayKey={todayKey}
          groupedByDay={groupedByDay}
          prevDayEvents={prevDayEvents}
          mobileDayEvents={mobileDayEvents}
          nextDayEvents={nextDayEvents}
          startHour={startHour}
          endHour={endHour}
          nowInfo={nowInfo}
          isFetching={isFetching}
          isDemo={isDemo}
          onPrevWeek={() => setWeekAnchorDate((d) => addDays(d, -7))}
          onNextWeek={() => setWeekAnchorDate((d) => addDays(d, 7))}
          onPrevDay={handlePrevDay}
          onNextDay={handleNextDay}
          onGoToday={handleGoToday}
          onOpenSearch={openSearch}
          onOpenSubscribe={() => setSubscribeOpen(true)}
          onSelectDayIndex={setSelectedDayIndex}
          onSelectEvent={onSelectEvent}
        />
      ) : (
        <DesktopAgendaView
          weekAnchorDate={weekAnchorDate}
          weekBounds={weekBounds}
          selectedDayDate={selectedDayDate}
          desktopDays={desktopDays}
          desktopMode={desktopMode}
          todayKey={todayKey}
          weekRangeLabel={weekRangeLabel}
          isoWeekNumber={isoWeekNumber}
          hiddenTypes={hiddenTypes}
          groupedByDay={groupedByDay}
          startHour={startHour}
          endHour={endHour}
          nowMs={nowMs}
          nowInfo={nowInfo}
          isFetching={isFetching}
          hasAnyEvents={events.length > 0}
          canExport={allParsed.length > 0}
          lastSyncLabel={lastSyncLabel}
          onPickDate={(d) => {
            setWeekAnchorDate(d);
            const dow = d.getDay();
            setSelectedDayIndex(dow === 0 ? 6 : dow - 1);
          }}
          onToggleType={toggleType}
          onGoToday={handleGoToday}
          onPrevRange={() => {
            if (desktopMode === "day") {
              handlePrevDay();
            } else {
              setWeekAnchorDate((d) => addDays(d, -7));
            }
          }}
          onNextRange={() => {
            if (desktopMode === "day") {
              handleNextDay();
            } else {
              setWeekAnchorDate((d) => addDays(d, 7));
            }
          }}
          onChangeMode={setDesktopMode}
          onOpenSubscribe={() => setSubscribeOpen(true)}
          onExportIcs={handleExportIcs}
          onSelectEvent={onSelectEvent}
        />
      )}

      {subscribeOpen && (
        <CalendarSubscribeModal
          open={subscribeOpen}
          isDemo={isDemo}
          onClose={() => setSubscribeOpen(false)}
        />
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
  const [fetchedPrevWeek, setFetchedPrevWeek] = useState<ScheduleEvent[]>([]);
  const [fetchedNextWeek, setFetchedNextWeek] = useState<ScheduleEvent[]>([]);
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
  const prevWeekBounds = useMemo(
    () => getWeekBounds(addDays(weekAnchorDate, -7)),
    [weekAnchorDate]
  );
  const nextWeekBounds = useMemo(
    () => getWeekBounds(addDays(weekAnchorDate, 7)),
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

  // Silently load cached / prefetch adjacent weeks so cross-week day swipes show real courses immediately
  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;
    let cancelled = false;

    const prevKey = getCacheKey(
      `agenda_${prevWeekBounds.startMs}_${prevWeekBounds.endMs}`
    );
    const nextKey = getCacheKey(
      `agenda_${nextWeekBounds.startMs}_${nextWeekBounds.endMs}`
    );

    // Only hit the network for an adjacent week when user is near that boundary & cache is missing
    const prefetch = async () => {
      const cachedPrev = getCachedEntry<ScheduleEvent[]>(prevKey);
      const cachedNext = getCachedEntry<ScheduleEvent[]>(nextKey);
      if (!cancelled) {
        setFetchedPrevWeek(cachedPrev?.data ?? []);
        setFetchedNextWeek(cachedNext?.data ?? []);
      }

      if (selectedDayIndex <= 1 && !cachedPrev) {
        try {
          const res = await fetchWithSWR(prevKey, CACHE_TTL.AGENDA, () =>
            isenApi.getAgenda(
              token,
              prevWeekBounds.startMs,
              prevWeekBounds.endMs,
              false,
              "low"
            )
          );
          if (!cancelled) setFetchedPrevWeek(res.data);
        } catch {
          // Silent background prefetch failure is non-fatal
        }
      }
      if (selectedDayIndex >= 5 && !cachedNext) {
        try {
          const res = await fetchWithSWR(nextKey, CACHE_TTL.AGENDA, () =>
            isenApi.getAgenda(
              token,
              nextWeekBounds.startMs,
              nextWeekBounds.endMs,
              false,
              "low"
            )
          );
          if (!cancelled) setFetchedNextWeek(res.data);
        } catch {
          // Silent background prefetch failure is non-fatal
        }
      }
    };

    void prefetch();
    return () => {
      cancelled = true;
    };
  }, [
    isLoading,
    isAuthenticated,
    isDemo,
    token,
    selectedDayIndex,
    prevWeekBounds.startMs,
    prevWeekBounds.endMs,
    nextWeekBounds.startMs,
    nextWeekBounds.endMs,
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

  const prevWeekEvents = useMemo(() => {
    if (isDemo) {
      return getDemoAgenda(addDays(weekAnchorDate, -7));
    }
    return fetchedPrevWeek;
  }, [isDemo, weekAnchorDate, fetchedPrevWeek]);

  const nextWeekEvents = useMemo(() => {
    if (isDemo) {
      return getDemoAgenda(addDays(weekAnchorDate, 7));
    }
    return fetchedNextWeek;
  }, [isDemo, weekAnchorDate, fetchedNextWeek]);

  const allVisibleEvents = useMemo(
    () => [...events, ...prevWeekEvents, ...nextWeekEvents],
    [events, prevWeekEvents, nextWeekEvents]
  );

  const selectedEvent = useMemo<ParsedScheduleEvent | null>(() => {
    if (!selectedEventId) return null;
    const parsedAll = parseScheduleEvents(allVisibleEvents);
    return parsedAll.find((ev) => ev.id === selectedEventId) ?? null;
  }, [allVisibleEvents, selectedEventId]);

  const selectedEventWeekBounds = useMemo(() => {
    if (selectedEvent) {
      const b = getWeekBounds(selectedEvent.start);
      return { startMs: b.startMs, endMs: b.endMs };
    }
    return { startMs: weekBounds.startMs, endMs: weekBounds.endMs };
  }, [selectedEvent, weekBounds.startMs, weekBounds.endMs]);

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
        prevWeekEvents={prevWeekEvents}
        nextWeekEvents={nextWeekEvents}
        isFetching={isFetching}
        isDemo={isDemo}
        error={error}
        onRetry={() => {
          forceRefreshRef.current = true;
          setForceTick((t) => t + 1);
        }}
        onSelectEvent={(id) => setSelectedEventId(id)}
      />

      {selectedEventId && (
        <EventDetailModal
          eventId={selectedEventId}
          referenceDate={selectedEvent?.start ?? weekAnchorDate}
          weekBounds={selectedEventWeekBounds}
          fallbackEvent={selectedEvent}
          onClose={() => setSelectedEventId(null)}
        />
      )}
    </AppShell>
  );
}
