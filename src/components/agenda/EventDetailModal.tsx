"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  X,
  Calendar,
  Clock,
  MapPin,
  Users,
  BookOpen,
  FileText,
  GraduationCap,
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
      const timeLabel = `${format(start, "HH:mm")} – ${format(end, "HH:mm")}`;
      return { dateLabel, timeLabel };
    }
  }

  const startFr = parseFrenchEventPart(startIso);
  const endFr = parseFrenchEventPart(endIso);
  if (startFr || endFr) {
    const dateLabel = startFr?.dateText || endFr?.dateText || "Date inconnue";
    const timeLabel =
      startFr && endFr
        ? `${startFr.timeText} – ${endFr.timeText}`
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0b0e18]/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_24px_60px_-8px_rgba(11,14,24,0.45)] outline-none sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-[#1e2042] px-5 py-4 text-white dark:bg-[#131827] dark:border-[var(--border-subtle)]">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              {details?.type && (
                <span className="mono-num inline-flex items-center rounded border border-[#80b8d3]/35 bg-[#80b8d3]/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#80b8d3]">
                  {details.type}
                </span>
              )}
              {details?.status && (
                <span className="mono-num inline-flex items-center rounded border border-[#34c774]/30 bg-[#34c774]/15 px-2 py-0.5 text-[11px] font-medium text-[#34c774]">
                  {details.status}
                </span>
              )}
              {details?.isPaper && (
                <span className="mono-num inline-flex items-center rounded bg-[#e70021] px-2 py-0.5 text-[11px] font-semibold text-white">
                  Épreuve papier
                </span>
              )}
            </div>
            <h2
              id="event-detail-title"
              className="font-display text-lg font-bold leading-snug text-white [overflow-wrap:anywhere]"
            >
              {details
                ? details.courseName || details.subject || "Détail du cours"
                : isLoading
                  ? "Chargement du cours..."
                  : "Détail du cours"}
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {isLoading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-4 w-2/3 rounded bg-[var(--border-subtle)]" />
              <div className="h-4 w-1/2 rounded bg-[var(--border-subtle)]" />
              <div className="h-20 w-full rounded-xl bg-[var(--border-subtle)]" />
              <div className="h-12 w-full rounded-xl bg-[var(--border-subtle)]" />
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex flex-col items-center gap-3 rounded-xl border border-[#e70021]/30 bg-[var(--status-danger-soft)] p-5 text-center text-[var(--status-danger)]"
            >
              <AlertCircle className="h-6 w-6 shrink-0" />
              <p className="text-sm font-medium">{error}</p>
              <button
                type="button"
                onClick={() => {
                  setFetchedForId(null);
                  setRetryTick((t) => t + 1);
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#e70021] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#b4001a] cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Réessayer
              </button>
            </div>
          ) : !details || isEmptyDetails ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center text-sm text-[var(--text-secondary)]">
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
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Réessayer
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {usingFallback && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                  <span>
                    Détails complémentaires WebAurion (module, groupes,
                    étudiants) indisponibles pour ce créneau.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFetchedForId(null);
                      setRetryTick((t) => t + 1);
                    }}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#3a8fb7] hover:underline dark:text-[#80b8d3] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Réessayer
                  </button>
                </div>
              )}
              {/* Date & Time */}
              {timeInfo && (
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 sm:grid-cols-2">
                  <div className="flex items-center gap-2.5 text-sm">
                    <Calendar className="h-4 w-4 shrink-0 text-[#e70021] dark:text-[#ff3b52]" />
                    <span className="font-medium text-[var(--text-primary)]">
                      {timeInfo.dateLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 text-sm">
                    <Clock className="h-4 w-4 shrink-0 text-[#3a8fb7] dark:text-[#80b8d3]" />
                    <span className="mono-num font-semibold text-[var(--text-primary)]">
                      {timeInfo.timeLabel}
                    </span>
                  </div>
                </div>
              )}

              {/* Metadata List */}
              <dl className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm">
                {rooms.length > 0 && (
                  <div className="flex items-start gap-3 px-4 py-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Salle(s)
                      </dt>
                      <dd className="mt-0.5 font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                        {rooms.join(", ")}
                      </dd>
                    </div>
                  </div>
                )}

                {teachers.length > 0 && (
                  <div className="flex items-start gap-3 px-4 py-3">
                    <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Enseignant(s)
                      </dt>
                      <dd className="mt-0.5 font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                        {teachers.join(", ")}
                      </dd>
                    </div>
                  </div>
                )}

                {groups.length > 0 && (
                  <div className="flex items-start gap-3 px-4 py-3">
                    <Users className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Groupe(s)
                      </dt>
                      <dd className="mt-0.5 font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                        {groups.join(", ")}
                      </dd>
                    </div>
                  </div>
                )}

                {details.module && (
                  <div className="flex items-start gap-3 px-4 py-3">
                    <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Module
                      </dt>
                      <dd className="mt-0.5 font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                        {details.module}
                      </dd>
                    </div>
                  </div>
                )}

                {details.description && (
                  <div className="flex items-start gap-3 px-4 py-3">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Description
                      </dt>
                      <dd className="mt-0.5 whitespace-pre-line text-[var(--text-primary)] [overflow-wrap:anywhere]">
                        {details.description}
                      </dd>
                    </div>
                  </div>
                )}
              </dl>

              {/* Expandable Students List */}
              {students.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                  <button
                    type="button"
                    onClick={() => setShowStudents((prev) => !prev)}
                    aria-expanded={showStudents}
                    className="flex min-h-[44px] w-full items-center justify-between px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--border-subtle)]/40 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-[var(--text-muted)]" />
                      <span>Étudiants inscrits ({students.length})</span>
                    </span>
                    {showStudents ? (
                      <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
                    )}
                  </button>
                  {showStudents && (
                    <ul className="max-h-48 divide-y divide-[var(--border-subtle)] overflow-y-auto border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-1 text-sm">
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
