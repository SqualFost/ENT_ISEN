"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { addDays, format } from "date-fns";
import { fr } from "date-fns/locale";
import { AppShell, useShellActions } from "@/components/layout/AppShell";
import { ApiErrorBanner } from "@/components/ui/ApiErrorBanner";
import { MobileDashboard } from "@/components/dashboard/MobileDashboard";
import { DesktopDashboard } from "@/components/dashboard/DesktopDashboard";
import {
  formatTotalMinutes,
  getCurrentWeekBounds,
  getWeekBounds,
  isAbsenceJustified,
  parseDurationMinutes,
  parseFrenchDateMs,
  toDateKey,
  type DashboardData,
  type RecentGradeItem,
} from "@/components/dashboard/dashboard-helpers";
import { useAuth } from "@/context/AuthContext";
import { useMediaQuery } from "@/lib/use-media-query";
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
  buildClassStatsMap,
  computeGrades,
  lookupClassStats,
  parseGradeValue,
} from "@/lib/grades-engine";
import { useSavedCursus } from "@/lib/cursus-storage";
import { getStructure } from "@/data/structures_notes";
import type { Notation, ScheduleEvent } from "@/types/isen";

const EventDetailModal = dynamic(
  () =>
    import("@/components/agenda/EventDetailModal").then(
      (m) => m.EventDetailModal
    ),
  { ssr: false }
);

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
  const {
    openSearch,
    openSuggestions,
    triggerRefresh,
    isRefreshing,
    lastSyncLabel,
    profilePhoto,
  } = useShellActions();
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
      includeDelta: false,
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

  const recentGrades = useMemo<RecentGradeItem[]>(() => {
    const classStatsMap = buildClassStatsMap(data.classNotations);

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
        return {
          ...item,
          classAvg: lookupClassStats(classStatsMap, code)?.avg ?? null,
        };
      });
  }, [data.notations, data.classNotations]);

  const recentAbsences = useMemo(
    () =>
      data.absences
        .toSorted((a, b) => parseFrenchDateMs(b.date) - parseFrenchDateMs(a.date))
        .slice(0, 2),
    [data.absences]
  );

  const firstName = data.personalInfo?.firstName?.trim() || "";

  return (
    <>
      {error && (
        <ApiErrorBanner message={error} onRetry={onRetry} className="mb-4" />
      )}

      {!isDesktop ? (
        <MobileDashboard
          firstName={firstName}
          profilePhoto={data.personalInfo?.photo || profilePhoto}
          todayFormatted={todayFormatted}
          isFetching={isFetching}
          isRefreshing={isRefreshing}
          currentOrNext={currentOrNext}
          courseTiming={courseTiming}
          gradeResult={gradeResult}
          activeCursus={activeCursus}
          recentAbsences={recentAbsences}
          recentGrades={recentGrades}
          laterTodayCourses={laterTodayCourses}
          onOpenSearch={openSearch}
          onOpenSuggestions={() => openSuggestions("suggestion")}
          onRefresh={() => void triggerRefresh()}
          onSelectEvent={onSelectEvent}
        />
      ) : (
        <DesktopDashboard
          firstName={firstName}
          todayFormatted={todayFormatted}
          lastSyncLabel={lastSyncLabel}
          isRefreshing={isRefreshing}
          currentOrNext={currentOrNext}
          todayCourses={todayCourses}
          laterTodayCourses={laterTodayCourses}
          upcomingWeekEvents={upcomingWeekEvents}
          gradeResult={gradeResult}
          activeCursus={activeCursus}
          absenceStats={absenceStats}
          recentGrades={recentGrades}
          recentAbsences={recentAbsences}
          onRefresh={() => void triggerRefresh()}
          onSelectEvent={onSelectEvent}
        />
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
        // Priority order for the serialized per-token WebAurion queue:
        // 1. Agenda (1.7s) -> Hero card & today's classes
        // 2. Notations (1.8s) -> Moyenne & ECTS
        // 3. Class notations (0.5s) -> Promo averages
        // 4. Absences (0.6s) -> Absence stats
        // 5. Weekend lookahead (0.8s, only if no remaining course this week)
        // 6. Personal informations (8.9s, low priority) -> First name & photo
        // Each resource updates React state immediately upon resolution so the
        // dashboard renders progressively instead of blocking behind personal_info.
        const coreResults = await Promise.allSettled([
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
          ).then((res) => {
            if (!cancelled) {
              setFetchedData((prev) => ({
                ...(prev ?? emptyData),
                agenda: res.data,
              }));
              setIsFetching(false);
            }
            return res;
          }),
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
          ).then((res) => {
            if (!cancelled) {
              setFetchedData((prev) => ({
                ...(prev ?? emptyData),
                notations: res.data,
              }));
            }
            return res;
          }),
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
          ).then((res) => {
            if (!cancelled) {
              setFetchedData((prev) => ({
                ...(prev ?? emptyData),
                classNotations: res.data,
              }));
            }
            return res;
          }),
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
          ).then((res) => {
            if (!cancelled) {
              setFetchedData((prev) => ({
                ...(prev ?? emptyData),
                absences: res.data,
              }));
            }
            return res;
          }),
        ]);

        const [agendaRes] = coreResults;

        for (const res of coreResults) {
          if (
            res.status === "fulfilled" &&
            res.value.isRevalidating &&
            res.value.revalidationPromise
          ) {
            bgPromises.push(res.value.revalidationPromise);
          }
        }
        if (!cancelled && bgPromises.length > 0) {
          setIsRevalidating(true);
        }

        const rejected = coreResults
          .filter((r): r is PromiseRejectedResult => r.status === "rejected")
          .map((r) => r.reason);

        const anyFulfilled = coreResults.some((r) => r.status === "fulfilled");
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
          if (rejected.length > 0 && !hasAnyCache) {
            setError(
              "Certaines données WebAurion n'ont pas pu être récupérées (délai dépassé ou erreur temporaire)."
            );
          }

          const resolvedAgenda: ScheduleEvent[] =
            agendaRes.status === "fulfilled"
              ? agendaRes.value.data
              : (cachedAgenda?.data ?? []);

          // Weekend / end-of-week lookahead: if no upcoming course remains in the ending week,
          // silently merge next week's schedule before fetching personal_info.
          if (getCurrentOrNextCourse(resolvedAgenda).status === "none") {
            const nextWeek = getWeekBounds(addDays(new Date(), 7));
            const nextKey = getCacheKey(
              `agenda_${nextWeek.startMs}_${nextWeek.endMs}`
            );
            try {
              const nextRes = await fetchWithSWR(
                nextKey,
                CACHE_TTL.AGENDA,
                () =>
                  isenApi.getAgenda(
                    token,
                    nextWeek.startMs,
                    nextWeek.endMs,
                    false,
                    "low"
                  ),
                { onRevalidateError: onBgError }
              );
              if (!cancelled) {
                if (nextRes.data.length > 0) {
                  setFetchedData((prev) => ({
                    ...(prev ?? emptyData),
                    agenda: [...resolvedAgenda, ...nextRes.data],
                  }));
                }
                if (nextRes.isRevalidating && nextRes.revalidationPromise) {
                  bgPromises.push(nextRes.revalidationPromise);
                  setIsRevalidating(true);
                }
              }
            } catch {
              // Non-fatal lookahead failure
            }
          }

          // Load personal_info last (slowest WebAurion scrape: profile + complement + photo)
          try {
            const personalRes = await fetchWithSWR(
              personalKey,
              CACHE_TTL.PERSONAL_INFO,
              () => isenApi.getPersonalInformations(token, false, "low"),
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
            );
            if (!cancelled) {
              setFetchedData((prev) => ({
                ...(prev ?? emptyData),
                personalInfo: personalRes.data,
              }));
              if (
                personalRes.isRevalidating &&
                personalRes.revalidationPromise
              ) {
                bgPromises.push(personalRes.revalidationPromise);
              }
            }
          } catch (err) {
            if (handleAuthError(err)) return;
            // Non-fatal: dashboard stays fully usable without firstName/photo
          }

          if (!cancelled && bgPromises.length > 0) {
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
    <AppShell title="Accueil" isRefreshing={isFetching || isRevalidating}>
      <DashboardContent
        data={data}
        isFetching={isFetching && !fetchedData && !isDemo}
        error={error}
        onRetry={() => setRetryTick((t) => t + 1)}
        onSelectEvent={(id) => setSelectedEventId(id)}
      />

      {selectedEventId && (
        <EventDetailModal
          eventId={selectedEventId}
          referenceDate={selectedEvent?.start}
          fallbackEvent={selectedEvent}
          onClose={() => setSelectedEventId(null)}
        />
      )}
    </AppShell>
  );
}
