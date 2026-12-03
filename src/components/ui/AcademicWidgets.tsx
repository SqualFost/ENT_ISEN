import React from "react";
import type { CourseColorKey } from "@/lib/agenda-parser";
import type { ClassStats, ComputedUe } from "@/lib/grades-engine";

export const COURSE_TYPE_STYLES: Record<
  CourseColorKey,
  {
    badge: string;
    border: string;
    rail: string;
    cardBg: string;
    dot: string;
    label: string;
  }
> = {
  cm: {
    badge:
      "border-[#26264c]/30 bg-[#f2f3f9] text-[#26264c] dark:border-[#80b8d3]/35 dark:bg-[#181e34] dark:text-[#80b8d3]",
    border: "border-l-[#26264c] dark:border-l-[#80b8d3]",
    rail: "bg-[#26264c] dark:bg-[#80b8d3]",
    cardBg:
      "bg-[#f2f3f9]/85 hover:bg-[#e6e8f4]/80 text-[#131827] dark:bg-[#181e34]/95 dark:hover:bg-[#1f2742] dark:text-[#f6f8fb]",
    dot: "bg-[#26264c] dark:bg-[#80b8d3]",
    label: "CM",
  },
  td: {
    badge:
      "border-[#0284c7]/35 bg-[#e8f5fc] text-[#0369a1] dark:border-[#38bdf8]/35 dark:bg-[#0e2638] dark:text-[#38bdf8]",
    border: "border-l-[#0284c7] dark:border-l-[#38bdf8]",
    rail: "bg-[#0284c7] dark:bg-[#38bdf8]",
    cardBg:
      "bg-[#e8f5fc]/90 hover:bg-[#d8eefb] text-[#0c2d42] dark:bg-[#0e2638]/95 dark:hover:bg-[#133249] dark:text-[#e8f5fc]",
    dot: "bg-[#0284c7] dark:bg-[#38bdf8]",
    label: "TD",
  },
  tp: {
    badge:
      "border-[#147d48]/35 bg-[#e8f7ee] text-[#147d48] dark:border-[#34c774]/35 dark:bg-[#102b20] dark:text-[#34c774]",
    border: "border-l-[#147d48] dark:border-l-[#34c774]",
    rail: "bg-[#147d48] dark:bg-[#34c774]",
    cardBg:
      "bg-[#e8f7ee]/90 hover:bg-[#d8f1e2] text-[#0d3321] dark:bg-[#102b20]/95 dark:hover:bg-[#15382a] dark:text-[#e8f7ee]",
    dot: "bg-[#147d48] dark:bg-[#34c774]",
    label: "TP",
  },
  exam: {
    badge:
      "border-[#e70021]/35 bg-[#fdecee] text-[#b4001a] dark:border-[#ff3b52]/40 dark:bg-[#31141b] dark:text-[#ff6678]",
    border: "border-l-[#e70021] dark:border-l-[#ff3b52]",
    rail: "bg-[#e70021] dark:bg-[#ff3b52]",
    cardBg:
      "bg-[#fdecee]/90 hover:bg-[#fbdde1] text-[#450a13] dark:bg-[#31141b]/95 dark:hover:bg-[#3f1922] dark:text-[#fdecee]",
    dot: "bg-[#e70021] dark:bg-[#ff3b52]",
    label: "EXAM",
  },
  projet: {
    badge:
      "border-[#b96b00]/35 bg-[#fef5e6] text-[#9a5800] dark:border-[#f5b038]/35 dark:bg-[#2e2210] dark:text-[#f5b038]",
    border: "border-l-[#b96b00] dark:border-l-[#f5b038]",
    rail: "bg-[#b96b00] dark:bg-[#f5b038]",
    cardBg:
      "bg-[#fef5e6]/90 hover:bg-[#fcebd0] text-[#3f2604] dark:bg-[#2e2210]/95 dark:hover:bg-[#3a2b14] dark:text-[#fef5e6]",
    dot: "bg-[#b96b00] dark:bg-[#f5b038]",
    label: "PROJET",
  },
  autre: {
    badge:
      "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
    border: "border-l-[#656d87] dark:border-l-[#8e96b0]",
    rail: "bg-[#656d87] dark:bg-[#8e96b0]",
    cardBg:
      "bg-[var(--bg-elevated)] hover:bg-[var(--border-subtle)]/50 text-[var(--text-primary)]",
    dot: "bg-[#656d87] dark:bg-[#8e96b0]",
    label: "AUTRE",
  },
};

export function CourseTypeBadge({
  type,
  colorKey,
  className = "",
}: {
  type: string;
  colorKey: CourseColorKey;
  className?: string;
}) {
  const style = COURSE_TYPE_STYLES[colorKey] ?? COURSE_TYPE_STYLES.autre;
  return (
    <span
      className={`mono-num inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${style.badge} ${className}`}
    >
      {type}
    </span>
  );
}

export function EctsSegmentedBar({
  ues,
  ects,
  totalEcts,
  surface = "default",
  className = "",
}: {
  ues?: ComputedUe[];
  ects: number;
  totalEcts: number;
  surface?: "default" | "brand";
  className?: string;
}) {
  const isBrand = surface === "brand";
  const creditUes = (ues ?? []).filter((u) => u.ects > 0);

  const segments: { key: string; weight: number; colorClass: string; title: string }[] =
    creditUes.length > 0
      ? creditUes.map((u, i) => ({
          key: `${u.ue}-${i}`,
          weight: u.ects,
          colorClass: u.isValidated
            ? isBrand
              ? "bg-[#34c774]"
              : "bg-[var(--status-success)]"
            : u.isComplete
              ? isBrand
                ? "bg-[#ff3b52]"
                : "bg-[var(--status-danger)]"
              : u.moyenne !== null
                ? isBrand
                  ? "bg-[#80b8d3]"
                  : "bg-[var(--isen-sky)]"
                : isBrand
                  ? "bg-white/15"
                  : "bg-[var(--border-subtle)]",
          title: `${u.ue} (${u.ects} ECTS)`,
        }))
      : Array.from({ length: 6 }, (_, idx) => {
          const threshold = ((idx + 1) / 6) * Math.max(1, totalEcts);
          const filled = totalEcts > 0 && ects >= threshold - 0.5;
          return {
            key: `seg-${idx}`,
            weight: 1,
            colorClass: filled
              ? isBrand
                ? "bg-[#34c774]"
                : "bg-[var(--status-success)]"
              : isBrand
                ? "bg-white/15"
                : "bg-[var(--border-subtle)]",
            title: `${ects} / ${totalEcts} ECTS`,
          };
        });

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 ${
        isBrand
          ? "border-white/12 bg-white/6"
          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span
          className={`text-[10px] font-semibold uppercase tracking-[0.07em] ${
            isBrand ? "text-[#80b8d3]" : "text-[var(--text-secondary)]"
          }`}
        >
          Crédits ECTS validés
        </span>
        <span
          className={`mono-num text-xs font-bold ${
            isBrand ? "text-white" : "text-[var(--text-primary)]"
          }`}
        >
          {ects} / {totalEcts}
        </span>
      </div>
      <div className="mt-2 flex h-2 w-full items-center gap-1" aria-hidden="true">
        {segments.map((seg) => (
          <div
            key={seg.key}
            title={seg.title}
            style={{ flexGrow: seg.weight }}
            className={`h-full rounded-[3px] transition-colors ${seg.colorClass}`}
          />
        ))}
      </div>
    </div>
  );
}

export function ClassRangeBar({
  stats,
  studentNote,
}: {
  stats: ClassStats;
  studentNote: number | null;
}) {
  const { min, avg, max } = stats;
  if (min === null && avg === null && max === null) return null;

  const clampPct = (n: number) => Math.max(0, Math.min(100, (n / 20) * 100));

  return (
    <div className="mt-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="mono-num text-[var(--text-muted)]">
          MIN{" "}
          <strong className="font-semibold text-[var(--text-primary)]">
            {min !== null ? min.toFixed(2) : "—"}
          </strong>
        </span>
        <span className="mono-num text-[var(--text-secondary)]">
          CLASSE{" "}
          <strong className="font-semibold text-[var(--text-primary)]">
            {avg !== null ? avg.toFixed(2) : "—"}
          </strong>
        </span>
        <span className="mono-num text-[var(--text-muted)]">
          MAX{" "}
          <strong className="font-semibold text-[var(--text-primary)]">
            {max !== null ? max.toFixed(2) : "—"}
          </strong>
        </span>
      </div>
      <div className="relative mt-2 h-2.5 w-full">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[var(--border-subtle)]" />
        {min !== null && max !== null && max > min && (
          <div
            className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-[#3a8fb7]/55 dark:bg-[#80b8d3]/55"
            style={{
              left: `${clampPct(min)}%`,
              width: `${Math.max(2, clampPct(max) - clampPct(min))}%`,
            }}
          />
        )}
        {avg !== null && (
          <div
            className="absolute top-0 bottom-0 w-0.5 -translate-x-1/2 rounded-full bg-[var(--text-primary)]"
            style={{ left: `${clampPct(avg)}%` }}
            title={`Moyenne classe : ${avg.toFixed(2)}`}
          />
        )}
        {studentNote !== null && (
          <div
            className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-[var(--bg-surface)] bg-[#e70021] dark:bg-[#ff3b52]"
            style={{ left: `${clampPct(studentNote)}%` }}
            title={`Votre note : ${studentNote.toFixed(2)}`}
          />
        )}
      </div>
    </div>
  );
}
