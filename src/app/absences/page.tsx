"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Search,
  Check,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useAuth } from "@/context/AuthContext";
import {
  CACHE_TTL,
  IsenApiError,
  fetchWithSWR,
  getCacheKey,
  getCachedEntry,
  isenApi,
} from "@/lib/isen-api";
import { DEMO_ABSENCES } from "@/lib/demo-data";
import { useMediaQuery } from "@/lib/use-media-query";
import type { Absence } from "@/types/isen";

type FilterTab = "all" | "unjustified" | "justified";

const MONTH_NAMES = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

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
  if (m === 0) return `${h} h`;
  return `${h}h${String(m).padStart(2, "0")}`;
}

function getMonthHeading(dateStr: unknown): string {
  if (typeof dateStr !== "string") return "Autres";
  const m = dateStr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return "Autres";
  const monthIdx = Number(m[2]) - 1;
  return MONTH_NAMES[monthIdx] ?? "Autres";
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
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const [filter, setFilter] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;

    let cancelled = false;
    const load = async () => {
      const cacheKey = getCacheKey("absences");
      const cached = getCachedEntry<Absence[]>(cacheKey);
      if (cached) {
        setFetchedAbsences(cached.data);
        setIsFetching(false);
      } else {
        setIsFetching(true);
      }
      setIsRevalidating(false);
      setError(null);

      try {
        const res = await fetchWithSWR(
          cacheKey,
          CACHE_TTL.ABSENCES,
          () => isenApi.getAbsences(token),
          {
            onRevalidate: ({ data, changed }) => {
              if (!cancelled && changed) {
                setFetchedAbsences(data);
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
            setFetchedAbsences(res.data);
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
    let justifiedMinutes = 0;
    let unjustifiedMinutes = 0;
    let justifiedCount = 0;
    let unjustifiedCount = 0;

    for (const abs of absences) {
      const mins = parseDurationMinutes(abs.duration);
      totalMinutes += mins;
      if (isAbsenceJustified(abs.reason)) {
        justifiedCount += 1;
        justifiedMinutes += mins;
      } else {
        unjustifiedCount += 1;
        unjustifiedMinutes += mins;
      }
    }

    const total = absences.length;
    const justifiedPct =
      total > 0 ? Math.round((justifiedCount / total) * 100) : 100;

    return {
      total,
      durationLabel: formatTotalMinutes(totalMinutes),
      justifiedDuration: formatTotalMinutes(justifiedMinutes),
      unjustifiedDuration: formatTotalMinutes(unjustifiedMinutes),
      justifiedCount,
      unjustifiedCount,
      justifiedPct,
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
        teachers.some(
          (t) => typeof t === "string" && t.toLowerCase().includes(q)
        )
      );
    });
  }, [absences, filter, searchQuery]);

  const groupedByMonth = useMemo(() => {
    const groups: { month: string; minutes: number; items: Absence[] }[] = [];
    const map = new Map<string, { month: string; minutes: number; items: Absence[] }>();
    for (const abs of filteredAbsences) {
      const month = getMonthHeading(abs.date);
      let entry = map.get(month);
      if (!entry) {
        entry = { month, minutes: 0, items: [] };
        map.set(month, entry);
        groups.push(entry);
      }
      entry.items.push(abs);
      entry.minutes += parseDurationMinutes(abs.duration);
    }
    return groups;
  }, [filteredAbsences]);

  const isDesktop = useMediaQuery("(min-width: 768px)");

  const filterOptions = useMemo(
    () =>
      [
        { value: "all", label: `Toutes (${kpis.total})` },
        { value: "unjustified", label: `Injustifiées (${kpis.unjustifiedCount})` },
        { value: "justified", label: `Justifiées (${kpis.justifiedCount})` },
      ] as const,
    [kpis.total, kpis.unjustifiedCount, kpis.justifiedCount]
  );

  return (
    <AppShell title="Absences" isRefreshing={isRevalidating}>
      <div className="space-y-5 md:space-y-6">
        {/* Page Heading */}
        <header className="flex flex-wrap items-end justify-between gap-3 px-1 md:px-0">
          <div>
            <h1 className="text-[34px] font-bold leading-[1.15] tracking-[0.01em] text-[var(--text-primary)] md:text-[28px] md:tracking-[-0.01em]">
              Absences
            </h1>
            <p className="mt-1 hidden text-[14px] text-[var(--text-secondary)] md:block">
              Relevé de présence synchronisé depuis WebAurion
            </p>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-3 rounded-[14px] bg-[var(--status-danger-soft)] p-4 text-[14px] text-[var(--status-danger)] sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setRetryTick((t) => t + 1)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-[10px] bg-[#E70021] px-4 py-2 text-[13px] font-semibold text-white cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Réessayer
            </button>
          </div>
        )}

        {/* Summary Card */}
        <section
          aria-label="Résumé des absences"
          className="surface-card rounded-[16px] p-4 md:rounded-[12px] md:p-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-[14px] text-[var(--text-secondary)]">
                Total des absences
              </div>
              <div className="mt-0.5 flex items-baseline gap-2.5">
                <span className="tabular-nums text-[40px] font-bold leading-[1.1] tracking-[-0.02em] text-[var(--text-primary)]">
                  {kpis.total}
                </span>
                <span className="tabular-nums text-[17px] font-medium text-[var(--text-secondary)]">
                  ({kpis.durationLabel})
                </span>
              </div>
              <div className="mt-1 text-[13px] text-[var(--text-secondary)] tabular-nums">
                {kpis.total === 0
                  ? "Aucune absence enregistrée"
                  : `${kpis.justifiedPct} % justifiées`}
              </div>
            </div>

            {kpis.unjustifiedCount > 0 && (
              <div className="flex items-center gap-2.5 rounded-[10px] bg-[var(--status-danger-soft)] px-3.5 py-2.5 text-[14px] font-medium text-[var(--tint-text)]">
                <AlertCircle className="h-[18px] w-[18px] shrink-0" />
                <span>
                  {kpis.unjustifiedCount} absence
                  {kpis.unjustifiedCount > 1 ? "s" : ""} non justifiée
                  {kpis.unjustifiedCount > 1 ? "s" : ""} (
                  {kpis.unjustifiedDuration})
                </span>
              </div>
            )}
          </div>

          {/* Segmented Bar */}
          {kpis.total > 0 && (
            <div
              role="img"
              aria-label={`${kpis.justifiedCount} justifiées, ${kpis.unjustifiedCount} injustifiées`}
              className="mt-4 flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full bg-[var(--bg-fill)]"
            >
              {kpis.justifiedCount > 0 && (
                <span
                  style={{ flex: kpis.justifiedCount }}
                  className="bg-[var(--status-success-fill)]"
                />
              )}
              {kpis.unjustifiedCount > 0 && (
                <span
                  style={{ flex: kpis.unjustifiedCount }}
                  className="bg-[#E70021]"
                />
              )}
            </div>
          )}

          {/* Legend Breakdown */}
          <div className="mt-3 flex flex-col divide-y divide-[var(--border-subtle)]/50 text-[15px] md:flex-row md:flex-wrap md:gap-5 md:divide-y-0 md:text-[13px] md:text-[var(--text-secondary)]">
            <div className="flex items-center justify-between py-2 md:justify-start md:gap-2 md:py-0">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[var(--status-success-fill)]" />
                <span>Justifiées</span>
              </span>
              <span className="tabular-nums text-[var(--text-secondary)] md:font-medium md:text-[var(--text-primary)]">
                {kpis.justifiedCount} ({kpis.justifiedDuration})
              </span>
            </div>
            <div className="flex items-center justify-between py-2 md:justify-start md:gap-2 md:py-0">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#E70021]" />
                <span>Injustifiées</span>
              </span>
              <span className="tabular-nums text-[var(--text-secondary)] md:font-medium md:text-[var(--text-primary)]">
                {kpis.unjustifiedCount} ({kpis.unjustifiedDuration})
              </span>
            </div>
            <div className="flex items-center justify-between py-2 md:justify-start md:gap-2 md:py-0">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[var(--status-info)]" />
                <span>Durée totale</span>
              </span>
              <span className="tabular-nums text-[var(--text-secondary)] md:font-medium md:text-[var(--text-primary)]">
                {kpis.durationLabel}
              </span>
            </div>
          </div>
        </section>

        {/* Mobile Filter + Search Controls (< md) */}
        {!isDesktop && (
        <div className="space-y-3">
          <SegmentedControl
            ariaLabel="Filtrer les absences"
            value={filter}
            onChange={setFilter}
            options={filterOptions}
          />

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un cours, enseignant…"
              aria-label="Rechercher une absence"
              className="h-[44px] w-full rounded-[12px] bg-[var(--bg-surface)] pr-4 pl-10 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
            />
          </div>
        </div>
        )}

        {/* Loading State */}
        {isFetching && !isDemo && absences.length === 0 ? (
          <div className="space-y-3">
            <div className="h-24 animate-pulse rounded-[16px] bg-[var(--bg-surface)]" />
            <div className="h-24 animate-pulse rounded-[16px] bg-[var(--bg-surface)]" />
          </div>
        ) : !isDesktop ? (
          <>
            {/* Mobile Grouped List (< md) */}
            <div>
              {filteredAbsences.length === 0 ? (
                <div className="flex flex-col items-center gap-2.5 rounded-[16px] bg-[var(--bg-surface)] px-6 py-10 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-success-soft)] text-[var(--status-success)]">
                    <Check className="h-6 w-6" />
                  </span>
                  <p className="text-[17px] font-semibold text-[var(--text-primary)]">
                    Aucune absence à afficher.
                  </p>
                </div>
              ) : (
                <section className="overflow-hidden rounded-[16px] bg-[var(--bg-surface)] pb-2">
                  {groupedByMonth.map((group) => (
                    <div key={group.month}>
                      <div className="flex items-center justify-between px-4 pt-3.5 pb-1 text-[15px] font-semibold text-[var(--text-primary)]">
                        <span>{group.month}</span>
                        <span className="tabular-nums font-normal text-[var(--text-secondary)]">
                          {formatTotalMinutes(group.minutes)}
                        </span>
                      </div>

                      {group.items.map((abs, idx) => {
                        const justified = isAbsenceJustified(abs.reason);
                        const teachersList = Array.isArray(abs.teachers)
                          ? abs.teachers.filter(
                              (t): t is string =>
                                typeof t === "string" && t.trim().length > 0
                            )
                          : [];
                        return (
                          <article
                            key={`${abs.date ?? ""}-${abs.hours ?? ""}-${idx}`}
                            className="flex items-center gap-3 px-4 py-2.5"
                          >
                            <span
                              aria-hidden="true"
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                                justified
                                  ? "bg-[var(--status-success-soft)] text-[var(--status-success)]"
                                  : "bg-[var(--status-danger-soft)] text-[var(--tint-text)]"
                              }`}
                            >
                              {justified ? (
                                <Check className="h-[19px] w-[19px]" />
                              ) : (
                                <Clock className="h-[19px] w-[19px]" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <h2 className="truncate text-[16px] font-medium text-[var(--text-primary)]">
                                {abs.course || abs.subject || "Absence"}
                              </h2>
                              <p className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)] tabular-nums">
                                {[abs.date, abs.hours]
                                  .filter(Boolean)
                                  .join(", ")}
                                {teachersList.length > 0
                                  ? ` · ${teachersList.join(", ")}`
                                  : ""}
                              </p>
                              {abs.reason && (
                                <p className="truncate text-[12px] text-[var(--text-secondary)]">
                                  {abs.reason}
                                </p>
                              )}
                            </div>
                            <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                              <span className="tabular-nums text-[16px] font-semibold text-[var(--text-primary)]">
                                {abs.duration || "—"}
                              </span>
                              <span
                                className={`text-[13px] ${
                                  justified
                                    ? "text-[var(--status-success)]"
                                    : "text-[var(--tint-text)]"
                                }`}
                              >
                                {justified ? "Justifiée" : "Injustifiée"}
                              </span>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ))}
                </section>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Desktop History Table (>= md) */}
            <section className="overflow-hidden rounded-[12px] border border-[var(--border-desktop)] bg-[var(--bg-surface)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-desktop)] px-4 py-3">
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Historique
                </h2>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative w-60">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Rechercher un cours, prof…"
                      aria-label="Rechercher une absence"
                      className="h-9 w-full rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-desktop)] pr-3 pl-9 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none"
                    />
                  </div>
                  <SegmentedControl
                    size="sm"
                    ariaLabel="Filtrer les absences"
                    value={filter}
                    onChange={setFilter}
                    options={filterOptions}
                    className="w-[340px]"
                  />
                </div>
              </div>

              {filteredAbsences.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-12 text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--status-success-soft)] text-[var(--status-success)]">
                    <Check className="h-5 w-5" />
                  </span>
                  <p className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Aucune absence à afficher.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[var(--border-desktop)] text-[13px] font-medium text-[var(--text-secondary)]">
                        <th className="px-4 py-2.5 font-medium">Date</th>
                        <th className="px-4 py-2.5 font-medium">Cours</th>
                        <th className="px-4 py-2.5 font-medium">Horaire</th>
                        <th className="px-4 py-2.5 font-medium">Durée</th>
                        <th className="px-4 py-2.5 font-medium">Enseignant</th>
                        <th className="px-4 py-2.5 font-medium">Motif</th>
                        <th className="px-4 py-2.5 font-medium">Statut</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAbsences.map((abs, idx) => {
                        const justified = isAbsenceJustified(abs.reason);
                        const teachersList = Array.isArray(abs.teachers)
                          ? abs.teachers.filter(
                              (t): t is string =>
                                typeof t === "string" && t.trim().length > 0
                            )
                          : [];
                        return (
                          <tr
                            key={`${abs.date ?? ""}-${abs.hours ?? ""}-${idx}`}
                            className="border-b border-[var(--border-row)] text-[14px] last:border-b-0 hover:bg-[var(--bg-elevated)]/60"
                          >
                            <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[var(--text-secondary)]">
                              {abs.date || "—"}
                            </td>
                            <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                              {abs.course || abs.subject || "Absence"}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[var(--text-secondary)]">
                              {abs.hours || "—"}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-3 font-semibold text-[var(--text-primary)]">
                              {abs.duration || "—"}
                            </td>
                            <td className="px-4 py-3 text-[var(--text-secondary)]">
                              {teachersList.length > 0
                                ? teachersList.join(", ")
                                : "—"}
                            </td>
                            <td className="px-4 py-3 text-[var(--text-secondary)]">
                              {abs.reason || "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                                  justified
                                    ? "bg-[var(--status-success-soft)] text-[var(--status-success)]"
                                    : "bg-[var(--status-danger-soft)] text-[var(--tint-text)]"
                                }`}
                              >
                                {justified ? "Justifiée" : "Injustifiée"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
