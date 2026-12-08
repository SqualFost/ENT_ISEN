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
    hex: string;
    label: string;
    fullName: string;
  }
> = {
  cm: {
    badge:
      "bg-[#E9E8FA] text-[#3A38A8] dark:bg-[#24234A] dark:text-[#CBCAFF]",
    border: "border-l-[#5856D6] dark:border-l-[#7D7AFF]",
    rail: "bg-[#5856D6] dark:bg-[#7D7AFF]",
    cardBg:
      "bg-[#E9E8FA] hover:bg-[#DFDDF8] text-[#3A38A8] dark:bg-[#24234A] dark:hover:bg-[#2D2B5B] dark:text-[#CBCAFF]",
    dot: "bg-[#5856D6] dark:bg-[#7D7AFF]",
    hex: "#5856D6",
    label: "CM",
    fullName: "Cours magistral",
  },
  td: {
    badge:
      "bg-[#E1EFF7] text-[#1B5E85] dark:bg-[#122D3D] dark:text-[#A9D8F2]",
    border: "border-l-[#2E86B8] dark:border-l-[#5AB4E5]",
    rail: "bg-[#2E86B8] dark:bg-[#5AB4E5]",
    cardBg:
      "bg-[#E1EFF7] hover:bg-[#D3E7F3] text-[#1B5E85] dark:bg-[#122D3D] dark:hover:bg-[#18394D] dark:text-[#A9D8F2]",
    dot: "bg-[#2E86B8] dark:bg-[#5AB4E5]",
    hex: "#2E86B8",
    label: "TD",
    fullName: "Travaux dirigés",
  },
  tp: {
    badge:
      "bg-[#E2F5E7] text-[#1C6B32] dark:bg-[#11331B] dark:text-[#9DE5B0]",
    border: "border-l-[#30B455] dark:border-l-[#30D158]",
    rail: "bg-[#30B455] dark:bg-[#30D158]",
    cardBg:
      "bg-[#E2F5E7] hover:bg-[#D2EEDA] text-[#1C6B32] dark:bg-[#11331B] dark:hover:bg-[#174224] dark:text-[#9DE5B0]",
    dot: "bg-[#30B455] dark:bg-[#30D158]",
    hex: "#30B455",
    label: "TP",
    fullName: "Travaux pratiques",
  },
  exam: {
    badge:
      "bg-[#FCE4E7] text-[#A3001A] dark:bg-[#3D0F16] dark:text-[#FFB3BC]",
    border: "border-l-[#E70021] dark:border-l-[#FF3347]",
    rail: "bg-[#E70021] dark:bg-[#FF3347]",
    cardBg:
      "bg-[#FCE4E7] hover:bg-[#FAD2D7] text-[#A3001A] dark:bg-[#3D0F16] dark:hover:bg-[#4D141D] dark:text-[#FFB3BC]",
    dot: "bg-[#E70021] dark:bg-[#FF3347]",
    hex: "#E70021",
    label: "EXAM",
    fullName: "Examen",
  },
  projet: {
    badge:
      "bg-[#FFF0DB] text-[#8A5000] dark:bg-[#3A2808] dark:text-[#FFD08A]",
    border: "border-l-[#F28C00] dark:border-l-[#FF9F0A]",
    rail: "bg-[#F28C00] dark:bg-[#FF9F0A]",
    cardBg:
      "bg-[#FFF0DB] hover:bg-[#FFE4BF] text-[#8A5000] dark:bg-[#3A2808] dark:hover:bg-[#4A330B] dark:text-[#FFD08A]",
    dot: "bg-[#F28C00] dark:bg-[#FF9F0A]",
    hex: "#F28C00",
    label: "PROJET",
    fullName: "Projet",
  },
  autre: {
    badge:
      "bg-[#EEEEF0] text-[#6E6E73] dark:bg-[#2C2C2E] dark:text-[#98989F]",
    border: "border-l-[#8E8E93] dark:border-l-[#636366]",
    rail: "bg-[#8E8E93] dark:bg-[#636366]",
    cardBg:
      "bg-[#EEEEF0] hover:bg-[#E5E5EA] text-[#3A3A3F] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] dark:text-[#D1D1D6]",
    dot: "bg-[#8E8E93] dark:bg-[#636366]",
    hex: "#8E8E93",
    label: "AUTRE",
    fullName: "Autre",
  },
};

export const UE_BADGE_PALETTES = [
  {
    bg: "bg-[#E9E8FA] dark:bg-[#24234A]",
    text: "text-[#3A38A8] dark:text-[#CBCAFF]",
  },
  {
    bg: "bg-[#E1EFF7] dark:bg-[#122D3D]",
    text: "text-[#1B5E85] dark:text-[#A9D8F2]",
  },
  {
    bg: "bg-[#FFF0DB] dark:bg-[#3A2808]",
    text: "text-[#8A5000] dark:text-[#FFD08A]",
  },
  {
    bg: "bg-[#E2F5E7] dark:bg-[#11331B]",
    text: "text-[#1C6B32] dark:text-[#9DE5B0]",
  },
  {
    bg: "bg-[#FCE4E7] dark:bg-[#3D0F16]",
    text: "text-[#A3001A] dark:text-[#FFB3BC]",
  },
] as const;

export function getUePalette(index: number) {
  return UE_BADGE_PALETTES[index % UE_BADGE_PALETTES.length];
}

export function formatFrenchNumber(value: number, decimals = 2): string {
  return value.toFixed(decimals).replace(".", ",");
}

export function SplitDecimal({
  value,
  decimals = 2,
  intClassName = "",
  decClassName = "",
}: {
  value: number;
  decimals?: number;
  intClassName?: string;
  decClassName?: string;
}) {
  const [intPart, decPart] = value.toFixed(decimals).split(".");
  return (
    <span className={`tabular-nums whitespace-nowrap ${intClassName}`}>
      {intPart}
      <span className={decClassName}>,{decPart}</span>
    </span>
  );
}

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
      className={`tabular-nums inline-flex items-center rounded-[6px] px-2 py-0.5 text-[12px] font-semibold tracking-wide ${style.badge} ${className}`}
    >
      {type}
    </span>
  );
}

export function EctsSegmentedBar({
  ects,
  totalEcts,
  className = "",
}: {
  ues?: ComputedUe[];
  ects: number;
  totalEcts: number;
  surface?: "default" | "brand";
  className?: string;
}) {
  const pct =
    totalEcts > 0 ? Math.max(0, Math.min(100, (ects / totalEcts) * 100)) : 0;

  return (
    <div className={className}>
      <div className="flex items-center justify-between text-[14px]">
        <span className="text-[var(--text-secondary)]">Crédits ECTS</span>
        <span className="tabular-nums font-semibold text-[var(--text-primary)]">
          {ects} / {totalEcts}
        </span>
      </div>
      <div
        role="img"
        aria-label={`${ects} crédits validés sur ${totalEcts}`}
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-fill)]"
      >
        <div
          className="h-full rounded-full bg-[var(--text-primary)] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function ClassRangeBar({
  stats,
  studentNote,
  compact = false,
}: {
  stats: ClassStats;
  studentNote: number | null;
  compact?: boolean;
}) {
  const { min, avg, max } = stats;
  if (min === null && avg === null && max === null) return null;

  const clampPct = (n: number) => Math.max(0, Math.min(100, (n / 20) * 100));

  const ariaLabel = [
    min !== null && max !== null
      ? `Promo de ${formatFrenchNumber(min)} à ${formatFrenchNumber(max)}`
      : "",
    avg !== null ? `moyenne ${formatFrenchNumber(avg)}` : "",
    studentNote !== null ? `ta note ${formatFrenchNumber(studentNote)}` : "",
  ]
    .filter(Boolean)
    .join(", ");

  if (compact) {
    return (
      <div
        role="img"
        aria-label={ariaLabel}
        title={ariaLabel}
        className="relative h-[14px] w-[140px]"
      >
        <span className="absolute inset-x-0 top-[6px] h-[2px] rounded-full bg-[var(--border-subtle)]" />
        {min !== null && max !== null && max > min && (
          <span
            className="absolute top-[5px] h-[4px] rounded-[2px] bg-[#C7C7CC] dark:bg-[#636366]"
            style={{
              left: `${clampPct(min)}%`,
              width: `${Math.max(2, clampPct(max) - clampPct(min))}%`,
            }}
          />
        )}
        {avg !== null && (
          <span
            className="absolute top-[2px] h-[10px] w-[2px] -translate-x-1/2 rounded-full bg-[var(--text-secondary)]"
            style={{ left: `${clampPct(avg)}%` }}
          />
        )}
        {studentNote !== null && (
          <span
            className="absolute top-[2px] h-[10px] w-[10px] -translate-x-1/2 rounded-full border-2 border-[var(--bg-surface)] bg-[#E70021]"
            style={{ left: `${clampPct(studentNote)}%` }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="mt-2 rounded-[10px] bg-[var(--bg-elevated)] px-3 py-2 dark:bg-[var(--bg-fill)]/70">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-secondary)]">
        <span className="tabular-nums">
          Min{" "}
          <strong className="font-semibold text-[var(--text-primary)]">
            {min !== null ? formatFrenchNumber(min) : "—"}
          </strong>
        </span>
        <span className="tabular-nums">
          Moy. promo{" "}
          <strong className="font-semibold text-[var(--text-primary)]">
            {avg !== null ? formatFrenchNumber(avg) : "—"}
          </strong>
        </span>
        <span className="tabular-nums">
          Max{" "}
          <strong className="font-semibold text-[var(--text-primary)]">
            {max !== null ? formatFrenchNumber(max) : "—"}
          </strong>
        </span>
      </div>
      <div
        role="img"
        aria-label={ariaLabel}
        className="relative mt-1.5 h-[14px] w-full"
      >
        <span className="absolute inset-x-0 top-[6px] h-[2px] rounded-full bg-[var(--border-subtle)]" />
        {min !== null && max !== null && max > min && (
          <span
            className="absolute top-[5px] h-[4px] rounded-[2px] bg-[#C7C7CC] dark:bg-[#636366]"
            style={{
              left: `${clampPct(min)}%`,
              width: `${Math.max(2, clampPct(max) - clampPct(min))}%`,
            }}
          />
        )}
        {avg !== null && (
          <span
            className="absolute top-[2px] h-[10px] w-[2px] -translate-x-1/2 rounded-full bg-[var(--text-secondary)]"
            style={{ left: `${clampPct(avg)}%` }}
          />
        )}
        {studentNote !== null && (
          <span
            className="absolute top-[2px] h-[10px] w-[10px] -translate-x-1/2 rounded-full border-2 border-[var(--bg-surface)] bg-[#E70021]"
            style={{ left: `${clampPct(studentNote)}%` }}
          />
        )}
      </div>
    </div>
  );
}
