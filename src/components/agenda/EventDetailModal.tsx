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
  fetchWithCache,
  getCacheKey,
  isenApi,
} from "@/lib/isen-api";
import { getDemoEventDetails } from "@/lib/demo-data";
import type { ScheduleEventDetails } from "@/types/isen";

export interface EventDetailModalProps {
  eventId: string | null;
  referenceDate?: Date;
  onClose: () => void;
}

function formatEventDateTime(startIso: string, endIso: string): {
  dateLabel: string;
  timeLabel: string;
} {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { dateLabel: "Date inconnue", timeLabel: "—" };
  }
  const rawDate = format(start, "EEEE d MMMM yyyy", { locale: fr });
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  const timeLabel = `${format(start, "HH:mm")} – ${format(end, "HH:mm")}`;
  return { dateLabel, timeLabel };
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
      onClose={onClose}
    />
  );
}

function EventDetailModalContent({
  eventId,
  referenceDate,
  onClose,
}: {
  eventId: string;
  referenceDate?: Date;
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

    let cancelled = false;
    const load = async () => {
      setError(null);
      try {
        const res = await fetchWithCache(
          getCacheKey(`event_${eventId}`),
          CACHE_TTL.EVENT_DETAILS,
          () => isenApi.getEventDetails(token, eventId)
        );
        if (!cancelled) {
          setFetchedDetails(res.data);
          setFetchedForId(eventId);
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled) {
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
  }, [eventId, isDemo, token, retryTick, handleAuthError]);

  const isLoading = !isDemo && fetchedForId !== eventId && !error;
  const details = isDemo
    ? demoDetails
    : fetchedForId === eventId
      ? fetchedDetails
      : null;

  const timeInfo = details
    ? formatEventDateTime(details.start, details.end)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl outline-none sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] bg-[#26264c] px-5 py-4 text-white dark:bg-[#14162b]">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              {details?.type && (
                <span className="inline-flex items-center rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-[#80b8d3]">
                  {details.type}
                </span>
              )}
              {details?.status && (
                <span className="inline-flex items-center rounded-md bg-emerald-500/20 px-2 py-0.5 text-xs font-medium text-emerald-200">
                  {details.status}
                </span>
              )}
              {details?.isPaper && (
                <span className="inline-flex items-center rounded-md bg-[#e70021]/90 px-2 py-0.5 text-xs font-semibold text-white">
                  Épreuve papier
                </span>
              )}
            </div>
            <h2
              id="event-detail-title"
              className="font-display text-lg font-bold leading-snug text-white"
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
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-white/80 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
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
              className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-center text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
            >
              <AlertCircle className="h-6 w-6 shrink-0" />
              <p className="text-sm font-medium">{error}</p>
              <button
                type="button"
                onClick={() => {
                  setFetchedForId(null);
                  setRetryTick((t) => t + 1);
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#e70021] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#b4001a] cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Réessayer
              </button>
            </div>
          ) : !details ? (
            <div className="py-8 text-center text-sm text-[var(--text-secondary)]">
              Aucun détail disponible pour cet événement.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Date & Time */}
              {timeInfo && (
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 sm:grid-cols-2">
                  <div className="flex items-center gap-2.5 text-sm">
                    <Calendar className="h-4 w-4 shrink-0 text-[#e70021]" />
                    <span className="font-medium">{timeInfo.dateLabel}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-sm">
                    <Clock className="h-4 w-4 shrink-0 text-[#80b8d3]" />
                    <span className="font-semibold tabular-nums">
                      {timeInfo.timeLabel}
                    </span>
                  </div>
                </div>
              )}

              {/* Metadata List */}
              <dl className="space-y-3 text-sm">
                {Array.isArray(details.rooms) && details.rooms.length > 0 && (
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    <div>
                      <dt className="text-xs font-medium text-[var(--text-secondary)]">
                        Salle(s)
                      </dt>
                      <dd className="font-medium">{details.rooms.join(", ")}</dd>
                    </div>
                  </div>
                )}

                {Array.isArray(details.teachers) && details.teachers.length > 0 && (
                  <div className="flex items-start gap-3">
                    <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    <div>
                      <dt className="text-xs font-medium text-[var(--text-secondary)]">
                        Enseignant(s)
                      </dt>
                      <dd className="font-medium">
                        {details.teachers.join(", ")}
                      </dd>
                    </div>
                  </div>
                )}

                {Array.isArray(details.groups) && details.groups.length > 0 && (
                  <div className="flex items-start gap-3">
                    <Users className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    <div>
                      <dt className="text-xs font-medium text-[var(--text-secondary)]">
                        Groupe(s)
                      </dt>
                      <dd className="font-medium">{details.groups.join(", ")}</dd>
                    </div>
                  </div>
                )}

                {details.module && (
                  <div className="flex items-start gap-3">
                    <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    <div>
                      <dt className="text-xs font-medium text-[var(--text-secondary)]">
                        Module
                      </dt>
                      <dd className="font-medium">{details.module}</dd>
                    </div>
                  </div>
                )}

                {details.description && (
                  <div className="flex items-start gap-3">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    <div>
                      <dt className="text-xs font-medium text-[var(--text-secondary)]">
                        Description
                      </dt>
                      <dd className="whitespace-pre-line text-[var(--text-primary)]">
                        {details.description}
                      </dd>
                    </div>
                  </div>
                )}
              </dl>

              {/* Expandable Students List */}
              {Array.isArray(details.students) && details.students.length > 0 && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                  <button
                    type="button"
                    onClick={() => setShowStudents((prev) => !prev)}
                    aria-expanded={showStudents}
                    className="flex min-h-[44px] w-full items-center justify-between px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--border-subtle)]/40 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-[var(--text-secondary)]" />
                      <span>
                        Étudiants inscrits ({details.students.length})
                      </span>
                    </span>
                    {showStudents ? (
                      <ChevronUp className="h-4 w-4 text-[var(--text-secondary)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
                    )}
                  </button>
                  {showStudents && (
                    <ul className="max-h-48 divide-y divide-[var(--border-subtle)] overflow-y-auto border-t border-[var(--border-subtle)] px-4 py-1 text-sm">
                      {details.students.map((student, idx) => (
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
