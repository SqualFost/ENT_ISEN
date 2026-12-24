"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  X,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  CACHE_TTL,
  IsenApiError,
  fetchWithSWR,
  getCacheKey,
  getCachedEntry,
  invalidateCache,
  isEventDetailsEmpty,
  isenApi,
} from "@/lib/isen-api";
import type { ParsedScheduleEvent } from "@/lib/agenda-parser";
import { getWeekBounds } from "@/lib/date-utils";
import { COURSE_TYPE_STYLES } from "@/components/ui/AcademicWidgets";
import { getDemoEventDetails } from "@/lib/demo-data";
import type { ScheduleEventDetails } from "@/types/isen";

export interface EventDetailModalProps {
  eventId: string | null;
  referenceDate?: Date;
  weekBounds?: { startMs: number; endMs: number };
  fallbackEvent?: ParsedScheduleEvent | null;
  onClose: () => void;
}

function resolveWeekBounds(
  weekBounds?: { startMs: number; endMs: number },
  fallbackEvent?: ParsedScheduleEvent | null,
  referenceDate?: Date
): { startMs: number; endMs: number } {
  if (weekBounds) return weekBounds;
  const { startMs, endMs } = getWeekBounds(
    fallbackEvent?.start ?? referenceDate ?? new Date()
  );
  return { startMs, endMs };
}

function parseFrenchEventPart(
  raw?: string
): { dateText: string; timeText: string } | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const m = trimmed.match(/^(?:Du|Au)?\s*(.+?)\s+[àa]\s+(\d{1,2}:\d{2})/i);
  if (!m) return null;
  const rawDate = m[1].trim();
  const dateText = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  return { dateText, timeText: m[2].trim() };
}

function formatEventDateTime(
  startIso?: string,
  endIso?: string
): {
  dateLabel: string;
  timeLabel: string;
} {
  if (typeof startIso === "string" && typeof endIso === "string") {
    const start = new Date(startIso);
    const end = new Date(endIso);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      const rawDate = format(start, "EEEE d MMMM yyyy", { locale: fr });
      const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
      const timeLabel = `de ${format(start, "HH:mm")} à ${format(end, "HH:mm")}`;
      return { dateLabel, timeLabel };
    }
  }

  const startFr = parseFrenchEventPart(startIso);
  const endFr = parseFrenchEventPart(endIso);
  if (startFr || endFr) {
    const dateLabel = startFr?.dateText || endFr?.dateText || "Date inconnue";
    const timeLabel =
      startFr && endFr
        ? `de ${startFr.timeText} à ${endFr.timeText}`
        : startFr?.timeText || endFr?.timeText || "—";
    return { dateLabel, timeLabel };
  }

  return { dateLabel: "Date inconnue", timeLabel: "—" };
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selectors = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    '[tabindex]:not([tabindex="-1"])',
  ].join(", ");
  return Array.from(container.querySelectorAll<HTMLElement>(selectors)).filter(
    (el) => !el.hasAttribute("disabled") && el.offsetParent !== null
  );
}

export function EventDetailModal({
  eventId,
  referenceDate,
  weekBounds,
  fallbackEvent,
  onClose,
}: EventDetailModalProps) {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (eventId && !wasOpenRef.current) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      wasOpenRef.current = true;
    } else if (!eventId && wasOpenRef.current) {
      wasOpenRef.current = false;
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && typeof prev.focus === "function") {
        prev.focus();
      }
    }
  }, [eventId]);

  if (!eventId) return null;

  return (
    <EventDetailModalContent
      key={eventId}
      eventId={eventId}
      referenceDate={referenceDate}
      weekBounds={weekBounds}
      fallbackEvent={fallbackEvent}
      onClose={onClose}
    />
  );
}

function EventDetailModalContent({
  eventId,
  referenceDate,
  weekBounds,
  fallbackEvent,
  onClose,
}: {
  eventId: string;
  referenceDate?: Date;
  weekBounds?: { startMs: number; endMs: number };
  fallbackEvent?: ParsedScheduleEvent | null;
  onClose: () => void;
}) {
  const { token, isDemo, handleAuthError } = useAuth();
  const [fetchedDetails, setFetchedDetails] =
    useState<ScheduleEventDetails | null>(null);
  const [fetchedForId, setFetchedForId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showStudents, setShowStudents] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const studentsListRef = useRef<HTMLUListElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startedInHeader: boolean;
    startY: number;
    startTime: number;
    lastY: number;
  }>({
    active: false,
    startedInHeader: false,
    startY: 0,
    startTime: 0,
    lastY: 0,
  });
  const dismissTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  // Prevent iOS Safari / mobile browsers from chaining touch scrolls to the page behind the modal
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;

    let lastTouchY = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        lastTouchY = e.touches[0].clientY;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const currentY = e.touches[0].clientY;
      const deltaY = currentY - lastTouchY;
      lastTouchY = currentY;

      const target = e.target as Node | null;
      const studentsList = studentsListRef.current;
      if (studentsList && target && studentsList.contains(target)) {
        const canScrollStudents =
          studentsList.scrollHeight > studentsList.clientHeight;
        const atTop = studentsList.scrollTop <= 0 && deltaY > 0;
        const atBottom =
          studentsList.scrollTop + studentsList.clientHeight >=
            studentsList.scrollHeight - 1 && deltaY < 0;
        if (canScrollStudents && !atTop && !atBottom) {
          return;
        }
        e.preventDefault();
        return;
      }

      const body = bodyRef.current;
      if (body && target && body.contains(target)) {
        const canScrollBody = body.scrollHeight > body.clientHeight + 1;
        const pullingDownFromTop = body.scrollTop <= 0 && deltaY > 0;
        const pullingUpFromBottom =
          body.scrollTop + body.clientHeight >= body.scrollHeight - 1 &&
          deltaY < 0;
        if (canScrollBody && !pullingDownFromTop && !pullingUpFromBottom) {
          return;
        }
        e.preventDefault();
        return;
      }

      e.preventDefault();
    };

    overlay.addEventListener("touchstart", onTouchStart, { passive: true });
    overlay.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      overlay.removeEventListener("touchstart", onTouchStart);
      overlay.removeEventListener("touchmove", onTouchMove);
    };
  }, []);

  const resetSheetPosition = () => {
    const panel = dialogRef.current;
    const overlay = overlayRef.current;
    if (panel) {
      panel.style.transition = "transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)";
      panel.style.transform = "";
    }
    if (overlay) {
      overlay.style.transition = "background-color 0.24s ease";
      overlay.style.backgroundColor = "";
    }
  };

  const handleSheetTouchStart = (
    e: React.TouchEvent,
    startedInHeader: boolean
  ) => {
    if (window.innerWidth >= 640 || e.touches.length !== 1) return;
    const target = e.target as Node | null;
    if (
      !startedInHeader &&
      studentsListRef.current &&
      target &&
      studentsListRef.current.contains(target)
    ) {
      return;
    }
    const body = bodyRef.current;
    if (!startedInHeader && body && body.scrollTop > 0) {
      return;
    }
    const touchY = e.touches[0].clientY;
    dragStateRef.current = {
      active: false,
      startedInHeader,
      startY: touchY,
      startTime: Date.now(),
      lastY: touchY,
    };
  };

  const handleSheetTouchMove = (e: React.TouchEvent) => {
    const state = dragStateRef.current;
    if (window.innerWidth >= 640 || e.touches.length !== 1) return;
    if (state.startTime === 0) return;

    const currentY = e.touches[0].clientY;
    const dy = currentY - state.startY;
    state.lastY = currentY;

    const body = bodyRef.current;
    if (!state.active) {
      if (dy <= 6) return;
      if (!state.startedInHeader && body && body.scrollTop > 0) {
        state.startTime = 0;
        return;
      }
      state.active = true;
    }

    const panel = dialogRef.current;
    const overlay = overlayRef.current;
    const clampedDy = Math.max(0, dy);
    if (panel) {
      panel.style.transition = "none";
      panel.style.transform = `translateY(${clampedDy}px)`;
    }
    if (overlay) {
      overlay.style.transition = "none";
      const progress = Math.min(1, clampedDy / 320);
      const isDark = document.documentElement.classList.contains("dark");
      const baseAlpha = isDark ? 0.6 : 0.3;
      overlay.style.backgroundColor = `rgba(0, 0, 0, ${(baseAlpha * (1 - progress)).toFixed(3)})`;
    }
  };

  const handleSheetTouchEnd = () => {
    const state = dragStateRef.current;
    if (!state.active) {
      state.startTime = 0;
      return;
    }
    const dy = Math.max(0, state.lastY - state.startY);
    const elapsed = Math.max(1, Date.now() - state.startTime);
    const velocity = dy / elapsed;
    state.active = false;
    state.startTime = 0;

    if (dy > 90 || (dy > 45 && velocity > 0.45)) {
      const panel = dialogRef.current;
      const overlay = overlayRef.current;
      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      if (prefersReducedMotion || !panel) {
        onClose();
        return;
      }
      panel.style.transition = "transform 0.22s cubic-bezier(0.32, 0.72, 0, 1)";
      panel.style.transform = "translateY(100%)";
      if (overlay) {
        overlay.style.transition = "background-color 0.22s ease";
        overlay.style.backgroundColor = "rgba(0, 0, 0, 0)";
      }
      dismissTimerRef.current = window.setTimeout(() => {
        dismissTimerRef.current = null;
        onClose();
      }, 210);
      return;
    }

    resetSheetPosition();
  };

  const demoDetails = useMemo(() => {
    if (!isDemo) return null;
    return getDemoEventDetails(eventId, referenceDate);
  }, [isDemo, eventId, referenceDate]);

  useEffect(() => {
    const focusTarget = closeButtonRef.current ?? dialogRef.current;
    focusTarget?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = getFocusableElements(dialogRef.current);
        if (focusables.length === 0) {
          e.preventDefault();
          dialogRef.current.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || !dialogRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (active === last || !dialogRef.current.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (isDemo || !token) return;

    const shouldForce = retryTick > 0;
    const bounds = resolveWeekBounds(weekBounds, fallbackEvent, referenceDate);

    let cancelled = false;
    const load = async () => {
      const cacheKey = getCacheKey(`event_${eventId}`);
      const rawCached = !shouldForce
        ? getCachedEntry<ScheduleEventDetails>(cacheKey)
        : null;
      const validCached =
        rawCached && !isEventDetailsEmpty(rawCached.data) ? rawCached : null;

      if (rawCached && !validCached) {
        invalidateCache(cacheKey);
      }

      if (validCached) {
        setFetchedDetails(validCached.data);
        setFetchedForId(eventId);
      }
      setError(null);

      const fetchEventDetails = (forceRefresh: boolean) =>
        isenApi.getEventDetails(token, eventId, {
          startMs: bounds.startMs,
          endMs: bounds.endMs,
          eventStart: fallbackEvent?.start.toISOString(),
          eventEnd: fallbackEvent?.end.toISOString(),
          title: fallbackEvent?.title,
          forceRefresh,
        });

      try {
        const res = await fetchWithSWR(
          cacheKey,
          CACHE_TTL.EVENT_DETAILS,
          () => fetchEventDetails(shouldForce),
          {
            forceRefresh: shouldForce,
            onRevalidate: ({ data, changed }) => {
              if (cancelled) return;
              if (isEventDetailsEmpty(data)) {
                invalidateCache(cacheKey);
                return;
              }
              if (changed) {
                setFetchedDetails(data);
                setFetchedForId(eventId);
              }
            },
            onRevalidateError: (err) => {
              if (!cancelled) {
                handleAuthError(err);
              }
            },
          }
        );
        if (isEventDetailsEmpty(res.data)) {
          invalidateCache(cacheKey);
        }
        if (!cancelled && !validCached) {
          setFetchedDetails(res.data);
          setFetchedForId(eventId);
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled && !validCached) {
          setFetchedForId(eventId);
          setError(
            err instanceof IsenApiError
              ? err.message
              : "Impossible de charger les détails du cours."
          );
        }
      }
    };
    void load();

    return () => {
      cancelled = true;
    };
  }, [
    eventId,
    isDemo,
    token,
    retryTick,
    weekBounds,
    fallbackEvent,
    referenceDate,
    handleAuthError,
  ]);

  const isLoading = !isDemo && fetchedForId !== eventId && !error;
  const rawDetails = isDemo
    ? demoDetails
    : fetchedForId === eventId
      ? fetchedDetails
      : null;
  const isApiEmpty = isEventDetailsEmpty(rawDetails);
  const fallbackDetails: ScheduleEventDetails | null =
    isApiEmpty && fallbackEvent
      ? {
          id: fallbackEvent.id,
          start: fallbackEvent.start.toISOString(),
          end: fallbackEvent.end.toISOString(),
          status: "",
          subject: fallbackEvent.courseName || fallbackEvent.title,
          type: fallbackEvent.type,
          description: "",
          isPaper: false,
          rooms: fallbackEvent.room ? [fallbackEvent.room] : [],
          teachers: fallbackEvent.teacher ? [fallbackEvent.teacher] : [],
          students: [],
          groups: [],
          courseName: fallbackEvent.courseName || fallbackEvent.title,
          module: "",
        }
      : null;
  const details = !isApiEmpty ? rawDetails : fallbackDetails;
  const usingFallback = Boolean(isApiEmpty && fallbackDetails);

  const rooms = Array.isArray(details?.rooms) ? details.rooms : [];
  const teachers = Array.isArray(details?.teachers) ? details.teachers : [];
  const groups = Array.isArray(details?.groups) ? details.groups : [];
  const students = Array.isArray(details?.students) ? details.students : [];

  const isEmptyDetails = isEventDetailsEmpty(details);

  const timeInfo =
    details && !isEmptyDetails
      ? formatEventDateTime(details.start, details.end)
      : null;

  const typeStyle =
    fallbackEvent && COURSE_TYPE_STYLES[fallbackEvent.colorKey]
      ? COURSE_TYPE_STYLES[fallbackEvent.colorKey]
      : COURSE_TYPE_STYLES.autre;

  return (
    <div
      ref={overlayRef}
      className="animate-overlay fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/30 p-0 sm:items-center sm:p-4 dark:bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="animate-sheet relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[14px] bg-[var(--bg-page)] text-[var(--text-primary)] shadow-2xl outline-none overscroll-contain sm:max-w-[460px] sm:rounded-[14px] sm:border sm:border-[var(--border-desktop)] sm:bg-[var(--bg-surface)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle + Top Bar (draggable on mobile to dismiss) */}
        <div
          className="shrink-0 touch-none select-none"
          onTouchStart={(e) => handleSheetTouchStart(e, true)}
          onTouchMove={handleSheetTouchMove}
          onTouchEnd={handleSheetTouchEnd}
          onTouchCancel={handleSheetTouchEnd}
        >
          <div
            aria-hidden="true"
            className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-[var(--text-tertiary)] sm:hidden"
          />

          <div className="flex items-center justify-end px-4 pt-1 pb-0 sm:border-b sm:border-[var(--border-desktop)] sm:justify-between sm:px-5 sm:py-3.5">
            <span className="hidden text-[15px] font-semibold text-[var(--text-primary)] sm:inline">
              Détail du cours
            </span>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex min-h-[44px] items-center justify-center px-1 text-[17px] font-semibold text-[var(--tint-text)] sm:min-h-[32px] sm:min-w-[32px] sm:rounded-lg sm:text-[var(--text-secondary)] sm:hover:bg-[var(--bg-fill)] sm:hover:text-[var(--text-primary)] cursor-pointer"
            >
              <span className="sm:hidden">OK</span>
              <X className="hidden h-[18px] w-[18px] sm:block" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          ref={bodyRef}
          onTouchStart={(e) => handleSheetTouchStart(e, false)}
          onTouchMove={handleSheetTouchMove}
          onTouchEnd={handleSheetTouchEnd}
          onTouchCancel={handleSheetTouchEnd}
          className="noscroll flex-1 overflow-y-auto overscroll-contain touch-pan-y px-4 pt-1 pb-8 sm:p-5"
        >
          {isLoading ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-6 w-3/4 rounded-lg bg-[var(--bg-fill)]" />
              <div className="h-4 w-1/2 rounded-lg bg-[var(--bg-fill)]" />
              <div className="mt-4 h-32 w-full rounded-[12px] bg-[var(--bg-surface)] sm:bg-[var(--bg-fill)]" />
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex flex-col items-center gap-3 rounded-[12px] bg-[var(--status-danger-soft)] p-5 text-center text-[var(--status-danger)]"
            >
              <AlertCircle className="h-6 w-6 shrink-0" />
              <p className="text-[14px] font-medium">{error}</p>
              <button
                type="button"
                onClick={() => {
                  setFetchedForId(null);
                  setRetryTick((t) => t + 1);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] bg-[#E70021] px-4 py-2 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Réessayer
              </button>
            </div>
          ) : !details || isEmptyDetails ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center text-[14px] text-[var(--text-secondary)]">
              <p>
                Détails indisponibles pour ce créneau (ouvrez la semaine
                correspondante dans l&apos;agenda).
              </p>
              <button
                type="button"
                onClick={() => {
                  setFetchedForId(null);
                  setRetryTick((t) => t + 1);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] bg-[var(--bg-fill)] px-4 py-2 text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Réessayer
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Title & Schedule Summary */}
              <div className="px-1">
                <h2
                  id="event-detail-title"
                  className="text-[22px] font-bold leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]"
                >
                  {details.courseName || details.subject || "Détail du cours"}
                </h2>
                {rooms.length > 0 && (
                  <p className="mt-1 text-[16px] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                    {rooms.join(", ")}
                  </p>
                )}
                {timeInfo && (
                  <div className="mt-3.5 space-y-0.5 text-[16px]">
                    <p className="text-[var(--text-primary)]">
                      {timeInfo.dateLabel}
                    </p>
                    <p className="tabular-nums text-[var(--text-secondary)]">
                      {timeInfo.timeLabel}
                    </p>
                  </div>
                )}
              </div>

              {usingFallback && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-[var(--bg-surface)] px-4 py-2.5 text-[13px] text-[var(--text-secondary)] sm:border sm:border-[var(--border-desktop)] sm:bg-[var(--bg-elevated)]">
                  <span>
                    Détails complémentaires WebAurion indisponibles pour ce
                    créneau.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFetchedForId(null);
                      setRetryTick((t) => t + 1);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--tint-text)] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Réessayer
                  </button>
                </div>
              )}

              {/* Grouped Metadata Card */}
              <dl className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] sm:border sm:border-[var(--border-desktop)]">
                {details.type && (
                  <div className="flex items-center justify-between gap-3 px-4 py-3 text-[15px]">
                    <dt className="text-[var(--text-primary)]">Type</dt>
                    <dd className="flex items-center gap-2 text-right text-[var(--text-secondary)]">
                      <span
                        aria-hidden="true"
                        className={`h-2.5 w-2.5 rounded-full ${typeStyle.dot}`}
                      />
                      <span>{details.type}</span>
                    </dd>
                  </div>
                )}

                {details.status && (
                  <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 px-4 py-3 text-[15px]">
                    <dt className="text-[var(--text-primary)]">Statut</dt>
                    <dd className="text-right font-medium text-[var(--status-success)]">
                      {details.status}
                    </dd>
                  </div>
                )}

                {details.isPaper && (
                  <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 px-4 py-3 text-[15px]">
                    <dt className="text-[var(--text-primary)]">Format</dt>
                    <dd className="rounded-full bg-[var(--status-danger-soft)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--status-danger)]">
                      Épreuve papier
                    </dd>
                  </div>
                )}

                {teachers.length > 0 && (
                  <div className="flex items-start justify-between gap-4 border-t border-[var(--border-subtle)]/70 px-4 py-3 text-[15px]">
                    <dt className="shrink-0 text-[var(--text-primary)]">
                      Enseignant
                    </dt>
                    <dd className="text-right text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                      {teachers.join(", ")}
                    </dd>
                  </div>
                )}

                {groups.length > 0 && (
                  <div className="flex items-start justify-between gap-4 border-t border-[var(--border-subtle)]/70 px-4 py-3 text-[15px]">
                    <dt className="shrink-0 text-[var(--text-primary)]">
                      Groupe(s)
                    </dt>
                    <dd className="text-right text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                      {groups.join(", ")}
                    </dd>
                  </div>
                )}

                {details.module && (
                  <div className="flex items-start justify-between gap-4 border-t border-[var(--border-subtle)]/70 px-4 py-3 text-[15px]">
                    <dt className="shrink-0 text-[var(--text-primary)]">
                      Module
                    </dt>
                    <dd className="text-right text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                      {details.module}
                    </dd>
                  </div>
                )}

                {details.description && (
                  <div className="border-t border-[var(--border-subtle)]/70 px-4 py-3 text-[15px]">
                    <dt className="text-[13px] text-[var(--text-secondary)]">
                      Description
                    </dt>
                    <dd className="mt-1 whitespace-pre-line text-[var(--text-primary)] [overflow-wrap:anywhere]">
                      {details.description}
                    </dd>
                  </div>
                )}
              </dl>

              {/* Expandable Students List */}
              {students.length > 0 && (
                <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] sm:border sm:border-[var(--border-desktop)]">
                  <button
                    type="button"
                    onClick={() => setShowStudents((prev) => !prev)}
                    aria-expanded={showStudents}
                    className="flex min-h-[44px] w-full items-center justify-between px-4 py-2.5 text-[15px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    <span>Étudiants inscrits ({students.length})</span>
                    {showStudents ? (
                      <ChevronUp className="h-4 w-4 text-[var(--text-secondary)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
                    )}
                  </button>
                  {showStudents && (
                    <ul
                      ref={studentsListRef}
                      className="max-h-48 divide-y divide-[var(--border-subtle)]/70 overflow-y-auto overscroll-contain border-t border-[var(--border-subtle)]/70 px-4 py-1 text-[14px]"
                    >
                      {students.map((student, idx) => (
                        <li key={`${student}-${idx}`} className="py-2">
                          {student}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
