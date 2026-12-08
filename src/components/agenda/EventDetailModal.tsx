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
  const anchor = fallbackEvent?.start ?? referenceDate ?? new Date();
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
  return { startMs: monday.getTime(), endMs: sunday.getTime() };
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

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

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

      const fetchEventWithPrime = async (forceRefresh: boolean) => {
        const hintOpts = {
          startMs: bounds.startMs,
          endMs: bounds.endMs,
          eventStart: fallbackEvent?.start.toISOString(),
          eventEnd: fallbackEvent?.end.toISOString(),
          title: fallbackEvent?.title,
        };
        const first = await isenApi.getEventDetails(token, eventId, {
          ...hintOpts,
          forceRefresh,
        });
        if (!isEventDetailsEmpty(first)) {
          return first;
        }
        await isenApi.getAgenda(token, bounds.startMs, bounds.endMs, true);
        return isenApi.getEventDetails(token, eventId, {
          ...hintOpts,
          forceRefresh: true,
        });
      };

      try {
        const res = await fetchWithSWR(
          cacheKey,
          CACHE_TTL.EVENT_DETAILS,
          () => fetchEventWithPrime(shouldForce),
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
      className="animate-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4 dark:bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="animate-sheet relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[14px] bg-[var(--bg-page)] text-[var(--text-primary)] shadow-2xl outline-none sm:max-w-[460px] sm:rounded-[14px] sm:border sm:border-[var(--border-desktop)] sm:bg-[var(--bg-surface)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div
          aria-hidden="true"
          className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-[var(--text-tertiary)] sm:hidden"
        />

        {/* Top Bar */}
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

        {/* Scrollable Body */}
        <div className="noscroll flex-1 overflow-y-auto px-4 pt-1 pb-8 sm:p-5">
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
                    <ul className="max-h-48 divide-y divide-[var(--border-subtle)]/70 overflow-y-auto border-t border-[var(--border-subtle)]/70 px-4 py-1 text-[14px]">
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
