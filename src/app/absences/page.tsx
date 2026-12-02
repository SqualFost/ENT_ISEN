"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  Calendar,
  User,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  CACHE_TTL,
  IsenApiError,
  fetchWithCache,
  getCacheKey,
  isenApi,
} from "@/lib/isen-api";
import { DEMO_ABSENCES } from "@/lib/demo-data";
import type { Absence } from "@/types/isen";

type FilterTab = "all" | "unjustified" | "justified";

function isAbsenceJustified(reason: unknown): boolean {
  if (typeof reason !== "string") return false;
  const lower = reason.trim().toLowerCase();
  if (!lower) return false;
  if (
    lower.includes("non justifi") ||
    lower.includes("non-justifi") ||
    lower.includes("injustifi") ||
    lower.includes("unexcused")
  ) {
    return false;
  }
  return true;
}

function parseDurationMinutes(duration: unknown): number {
  if (typeof duration !== "string") return 0;
  const m = duration.trim().match(/^(\d+)\s*[:hH]\s*(\d{1,2})$/);
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

function formatTotalMinutes(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h${String(m).padStart(2, "0")}`;
}

export default function AbsencesPage() {
  const {
    token,
    isDemo,
    isAuthenticated,
    isLoading,
    lastUpdated,
    handleAuthError,
  } = useAuth();

  const [fetchedAbsences, setFetchedAbsences] = useState<Absence[]>([]);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const [filter, setFilter] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;

    let cancelled = false;
    const load = async () => {
      setIsFetching(true);
      setError(null);
      try {
        const res = await fetchWithCache(
          getCacheKey("absences"),
          CACHE_TTL.ABSENCES,
          () => isenApi.getAbsences(token)
        );
        if (!cancelled) {
          setFetchedAbsences(res.data);
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled) {
          setError(
            err instanceof IsenApiError
              ? err.message
              : "Impossible de charger les absences."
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
    lastUpdated.absences,
    retryTick,
    handleAuthError,
  ]);

  const absences = useMemo(
    () => (isDemo ? DEMO_ABSENCES : fetchedAbsences),
    [isDemo, fetchedAbsences]
  );

  const kpis = useMemo(() => {
    let totalMinutes = 0;
    let justifiedCount = 0;
    let unjustifiedCount = 0;

    for (const abs of absences) {
      totalMinutes += parseDurationMinutes(abs.duration);
      if (isAbsenceJustified(abs.reason)) {
        justifiedCount += 1;
      } else {
        unjustifiedCount += 1;
      }
    }

    return {
      total: absences.length,
      durationLabel: formatTotalMinutes(totalMinutes),
      justifiedCount,
      unjustifiedCount,
    };
  }, [absences]);

  const filteredAbsences = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return absences.filter((abs) => {
      const justified = isAbsenceJustified(abs.reason);
      if (filter === "justified" && !justified) return false;
      if (filter === "unjustified" && justified) return false;
      if (!q) return true;
      const course = typeof abs.course === "string" ? abs.course : "";
      const subject = typeof abs.subject === "string" ? abs.subject : "";
      const reason = typeof abs.reason === "string" ? abs.reason : "";
      const teachers = Array.isArray(abs.teachers) ? abs.teachers : [];
      return (
        course.toLowerCase().includes(q) ||
        subject.toLowerCase().includes(q) ||
        reason.toLowerCase().includes(q) ||
        teachers.some((t) => typeof t === "string" && t.toLowerCase().includes(q))
      );
    });
  }, [absences, filter, searchQuery]);

  return (
    <AppShell title="Absences">
      <div className="space-y-5">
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
              onClick={() => setRetryTick((t) => t + 1)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#e70021] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b4001a] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Réessayer
            </button>
          </div>
        )}

        {/* KPIs */}
        <section
          aria-label="Résumé des absences"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Total
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {kpis.total}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Durée totale
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {kpis.durationLabel}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#dc3545] dark:text-[#ff5c6c]">
              Injustifiées
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#dc3545] dark:text-[#ff5c6c]">
              {kpis.unjustifiedCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1f8f4e] dark:text-[#34c774]">
              Justifiées
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#1f8f4e] dark:text-[#34c774]">
              {kpis.justifiedCount}
            </p>
          </div>
        </section>

        {/* Filter Tabs & Search */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Filtrer les absences"
            className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
          >
            {(
              [
                { key: "all", label: `Toutes (${kpis.total})` },
                {
                  key: "unjustified",
                  label: `Injustifiées (${kpis.unjustifiedCount})`,
                },
                {
                  key: "justified",
                  label: `Justifiées (${kpis.justifiedCount})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                onClick={() => setFilter(tab.key)}
                className={`min-h-[44px] rounded-lg px-3 text-xs font-semibold transition-colors sm:px-4 sm:text-sm cursor-pointer ${
                  filter === tab.key
                    ? "bg-[#26264c] text-white dark:bg-[#e70021]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un cours, enseignant..."
              aria-label="Rechercher une absence"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 pr-4 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:border-[#26264c] focus:outline-none dark:focus:border-[#80b8d3]"
            />
          </div>
        </div>

        {/* Absence Cards */}
        {isFetching && !isDemo && absences.length === 0 ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="h-28 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
            <div className="h-28 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
          </div>
        ) : filteredAbsences.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
            Aucune absence à afficher.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredAbsences.map((abs, idx) => {
              const justified = isAbsenceJustified(abs.reason);
              const teachersList = Array.isArray(abs.teachers)
                ? abs.teachers.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
                : [];
              return (
                <article
                  key={`${abs.date ?? ""}-${abs.hours ?? ""}-${idx}`}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          justified
                            ? "bg-emerald-500/12 text-[#1f8f4e] dark:text-[#34c774]"
                            : "bg-red-500/12 text-[#dc3545] dark:text-[#ff5c6c]"
                        }`}
                      >
                        {justified ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        {justified ? "Justifiée" : "Injustifiée"}
                      </span>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                        <Clock className="h-3.5 w-3.5" />
                        {abs.duration || "—"}
                      </span>
                    </div>

                    <h2 className="mt-2.5 font-display text-base font-bold text-[var(--text-primary)]">
                      {abs.course || abs.subject || "Absence"}
                    </h2>
                    {abs.reason && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        Motif : {abs.reason}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--border-subtle)] pt-2.5 text-xs text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Calendar className="h-3.5 w-3.5" />
                      {[abs.date, abs.hours].filter(Boolean).join(" · ") || "—"}
                    </span>
                    {teachersList.length > 0 && (
                      <span className="inline-flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5" />
                        {teachersList.join(", ")}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
