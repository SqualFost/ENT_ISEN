"use client";

import React from "react";
import { Search } from "lucide-react";
import {
  ClassRangeBar,
  formatFrenchNumber,
} from "@/components/ui/AcademicWidgets";
import {
  lookupClassStats,
  parseGradeValue,
  type ClassStats,
  type OutsideNote,
} from "@/lib/grades-engine";
import type { Notation } from "@/types/isen";

export function OutsideStructureCard({
  items,
}: {
  items: OutsideNote[];
}) {
  if (items.length === 0) return null;

  return (
    <section
      aria-label="Notes hors maquette"
      className="surface-card overflow-hidden rounded-[14px] md:rounded-[12px]"
    >
      <div className="border-b border-[var(--border-subtle)] px-4 py-3.5 md:border-[var(--border-desktop)] md:bg-[var(--bg-elevated)]">
        <h2 className="text-[0.9375rem] font-semibold text-[var(--text-primary)]">
          Notes hors maquette ({items.length})
        </h2>
      </div>
      <div className="divide-y divide-[var(--border-subtle)]/70">
        {items.map((item, idx) => (
          <div key={`${item.code}-${idx}`} className="px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[0.9375rem] font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                  {item.name}
                </p>
                <p className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                  {[item.date, item.code, item.teachers.join(", ")]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {item.comments && (
                  <p className="mt-1 text-xs italic text-[var(--text-secondary)]">
                    « {item.comments} »
                  </p>
                )}
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <span className="text-lg font-semibold text-[var(--text-primary)]">
                  {formatFrenchNumber(item.note)}
                </span>
                <span className="text-xs text-[var(--text-secondary)]">
                  {" "}
                  /20
                </span>
              </div>
            </div>
            {item.classStats && (
              <ClassRangeBar
                stats={item.classStats}
                studentNote={item.note}
              />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function AllGradesTab({
  searchQuery,
  onSearchChange,
  notations,
  classStatsMap,
}: {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  notations: Notation[];
  classStatsMap: Map<string, ClassStats>;
}) {
  return (
    <div className="space-y-4">
      <search className="relative block md:max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Rechercher une note, un code, un enseignant…"
          aria-label="Rechercher dans toutes les notes"
          className="min-h-[44px] w-full rounded-[12px] bg-[var(--bg-surface)] py-2 pr-4 pl-10 text-[0.9375rem] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none md:min-h-[38px] md:rounded-[8px] md:border md:border-[var(--border-desktop)] md:py-1.5 md:text-sm md:focus:border-[#E70021]"
        />
      </search>

      {notations.length === 0 ? (
        <div className="surface-card rounded-[14px] p-8 text-center text-sm text-[var(--text-secondary)]">
          Aucune note ne correspond à votre recherche.
        </div>
      ) : (
        <section className="surface-card overflow-hidden rounded-[14px] md:rounded-[12px]">
          <div className="divide-y divide-[var(--border-subtle)]/70">
            {notations.map((n, idx) => {
              const val = parseGradeValue(n.note);
              const code = typeof n.code === "string" ? n.code.trim() : "";
              const classAvg = lookupClassStats(classStatsMap, code)?.avg ?? null;
              const teachersList = Array.isArray(n.teachers)
                ? n.teachers.filter(
                    (t): t is string =>
                      typeof t === "string" && t.trim().length > 0
                  )
                : [];

              return (
                <div
                  key={`${code}-${n.date ?? ""}-${idx}`}
                  className={`flex items-start justify-between gap-3 px-4 py-3${
                    idx >= 8 ? " cv-auto-item" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.9375rem] font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                      {n.name || "Évaluation"}
                    </p>
                    <p className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                      {[n.date, code, teachersList.join(", ")]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {n.comments && (
                      <p className="mt-1 text-xs italic text-[var(--text-secondary)]">
                        « {n.comments} »
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <span
                      className={`text-lg font-semibold ${
                        val !== null && val >= 14
                          ? "text-[var(--status-success)]"
                          : val !== null && val < 10
                            ? "text-[var(--tint-text)]"
                            : "text-[var(--text-primary)]"
                      }`}
                    >
                      {val !== null ? formatFrenchNumber(val) : n.note || "—"}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {" "}
                      /20
                    </span>
                    {classAvg !== null && (
                      <p className="text-xs text-[var(--text-secondary)]">
                        moy. {formatFrenchNumber(classAvg)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
