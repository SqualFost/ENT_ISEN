"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  SlidersHorizontal,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  Search,
  AlertCircle,
  RefreshCw,
  Target,
  Minus,
  Plus,
  X,
  BookOpen,
  AlertTriangle,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  ClassRangeBar,
  EctsSegmentedBar,
  SplitDecimal,
  formatFrenchNumber,
  getUePalette,
} from "@/components/ui/AcademicWidgets";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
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
import { DEMO_CLASS_NOTATIONS, DEMO_NOTATIONS } from "@/lib/demo-data";
import {
  getMajors,
  getSemesters,
  getStructure,
  type StructureSelection,
} from "@/data/structures_notes";
import {
  autoDetectCursus,
  computeGrades,
  parseGradeValue,
  stripYearPrefix,
  type ComputedEvaluation,
  type ComputedUe,
} from "@/lib/grades-engine";
import {
  resolveActiveCursus,
  saveCursus,
  useSavedCursus,
} from "@/lib/cursus-storage";
import type {
  ClassNotation,
  Notation,
  UeConfig,
} from "@/types/isen";

interface ExtraSimNote {
  id: string;
  ueName: string;
  label: string;
  coeff: number;
  rawValue: string;
}

function parseFrenchDateMs(dateStr: unknown): number {
  if (typeof dateStr !== "string") return 0;
  const m = dateStr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return 0;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
}

function getUeShortCode(ueName: string, index: number): string {
  const m = ueName.trim().match(/^(UE\s*\d+)/i);
  if (m) return m[1].replace(/\s+/g, "").toUpperCase();
  return `UE${index + 1}`;
}

function getUeDisplayName(ueName: string): string {
  const stripped = ueName.replace(/^UE\s*\d+\s*[-:·]?\s*/i, "").trim();
  return stripped || ueName;
}

function parseDecimalInput(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (!normalized || normalized === ".") return null;
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 0 || n > 20) return null;
  return n;
}

/**
 * Computes how much is needed on the remaining missing evaluations to:
 * 1) Validate the first incomplete UE (reach 10/20)
 * 2) Reach a target semester average (`goal`)
 */
function computeTargetNeeds(ues: ComputedUe[], goal: number) {
  const incompleteUe = ues.find(
    (u) => u.ects > 0 && !u.isComplete
  );
  if (!incompleteUe) return null;

  const missingEvalsInUe: {
    name: string;
    matiereName: string;
    weightInUe: number;
  }[] = [];

  let currentUeWeightedSum = 0;
  let currentUeWeight = 0;
  let missingUeWeight = 0;

  for (const m of incompleteUe.matieres) {
    const evalCoeffSum = m.evaluations.reduce((acc, ev) => acc + ev.coeff, 0);
    if (evalCoeffSum <= 0) continue;
    for (const ev of m.evaluations) {
      const effectiveWeight = (m.coeff * ev.coeff) / evalCoeffSum;
      if (ev.effectiveNote !== null) {
        currentUeWeightedSum += ev.effectiveNote * effectiveWeight;
        currentUeWeight += effectiveWeight;
      } else {
        missingUeWeight += effectiveWeight;
        missingEvalsInUe.push({
          name: ev.name,
          matiereName: m.name,
          weightInUe: effectiveWeight,
        });
      }
    }
  }

  if (missingUeWeight <= 0) return null;

  const totalUeWeight = currentUeWeight + missingUeWeight;
  const neededForUe =
    (10 * totalUeWeight - currentUeWeightedSum) / missingUeWeight;

  // Target overall semester average assuming all other UEs keep their current moyenne
  let otherEctsWeighted = 0;
  let totalCreditEcts = 0;
  for (const u of ues) {
    if (u.ects <= 0) continue;
    if (u.ue === incompleteUe.ue) {
      totalCreditEcts += u.ects;
    } else if (u.moyenne !== null) {
      otherEctsWeighted += u.moyenne * u.ects;
      totalCreditEcts += u.ects;
    }
  }

  let neededForGoal: number | null = null;
  let maxPossibleOverall: number | null = null;
  if (totalCreditEcts > 0 && incompleteUe.ects > 0) {
    const requiredUeAvg =
      (goal * totalCreditEcts - otherEctsWeighted) / incompleteUe.ects;
    neededForGoal =
      (requiredUeAvg * totalUeWeight - currentUeWeightedSum) / missingUeWeight;
    const maxUeAvg = (currentUeWeightedSum + 20 * missingUeWeight) / totalUeWeight;
    maxPossibleOverall =
      (otherEctsWeighted + maxUeAvg * incompleteUe.ects) / totalCreditEcts;
  }

  return {
    ue: incompleteUe,
    ueCode: getUeShortCode(incompleteUe.ue, ues.indexOf(incompleteUe)),
    firstMissing: missingEvalsInUe[0],
    missingCount: missingEvalsInUe.length,
    neededForUe,
    neededForGoal,
    maxPossibleOverall,
  };
}

function TargetCalculatorCard({
  ues,
  variant,
}: {
  ues: ComputedUe[];
  variant: "mobile" | "desktop";
}) {
  const [mode, setMode] = useState<"ue" | "goal">("ue");
  const [goal, setGoal] = useState<number>(14);

  const target = useMemo(() => computeTargetNeeds(ues, goal), [ues, goal]);
  if (!target) return null;

  const needUeClamped = Math.max(0, target.neededForUe);
  const ueAlreadySafe = target.neededForUe <= 0;
  const ueOutOfReach = target.neededForUe > 20;

  const targetLabel =
    target.missingCount === 1 && target.firstMissing
      ? target.firstMissing.name
      : `${target.missingCount} épreuves restantes`;

  const renderGoalResult = () => {
    if (target.neededForGoal === null) return null;
    if (target.neededForGoal > 20) {
      return (
        <div>
          <div className="text-[28px] font-bold text-[var(--tint-text)] md:text-[24px]">
            Hors de portée
          </div>
          <p className="mt-1 text-[13px] leading-snug text-[var(--text-secondary)]">
            {target.maxPossibleOverall !== null
              ? `Même avec 20/20, ta moyenne serait de ${formatFrenchNumber(target.maxPossibleOverall)}/20.`
              : "Objectif supérieur au maximum atteignable."}
          </p>
        </div>
      );
    }
    if (target.neededForGoal <= 0) {
      return (
        <div>
          <div className="text-[28px] font-bold text-[var(--status-success)] md:text-[24px]">
            Déjà acquis
          </div>
          <p className="mt-1 text-[13px] leading-snug text-[var(--text-secondary)]">
            Même avec 0/20 sur {targetLabel}.
          </p>
        </div>
      );
    }
    return (
      <div>
        <div className="tabular-nums text-[30px] font-bold text-[var(--text-primary)] md:text-[26px]">
          {formatFrenchNumber(target.neededForGoal)}{" "}
          <span className="text-[15px] font-normal text-[var(--text-secondary)]">
            /20
          </span>
        </div>
        <p className="mt-0.5 text-[13px] leading-snug text-[var(--text-secondary)]">
          de moyenne sur {targetLabel}.
        </p>
      </div>
    );
  };

  if (variant === "desktop") {
    return (
      <section
        aria-label="Il te faut combien ?"
        className="overflow-hidden rounded-[12px] border border-[var(--border-desktop)] bg-[var(--bg-surface)]"
      >
        <div className="flex items-center gap-2 border-b border-[var(--border-desktop)] px-4 py-3.5">
          <Target className="h-4 w-4 text-[var(--tint-text)]" />
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Il te faut combien ?
          </h2>
        </div>

        <div className="flex flex-col gap-4 p-4">
          <div>
            <div className="text-[13px] text-[var(--text-secondary)]">
              Pour valider {target.ueCode} ({target.ue.ects} ECTS)
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              {ueAlreadySafe ? (
                <span className="text-[24px] font-bold text-[var(--status-success)]">
                  Déjà validée
                </span>
              ) : ueOutOfReach ? (
                <span className="text-[24px] font-bold text-[var(--tint-text)]">
                  &gt; 20 /20
                </span>
              ) : (
                <>
                  <span className="tabular-nums text-[28px] font-bold text-[var(--text-primary)]">
                    {formatFrenchNumber(needUeClamped)}
                  </span>
                  <span className="text-[14px] text-[var(--text-secondary)]">
                    /20 minimum
                  </span>
                </>
              )}
            </div>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              sur {targetLabel}
            </p>
          </div>

          <div className="border-t border-[var(--border-desktop)] pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] text-[var(--text-secondary)]">
                Moyenne visée
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Baisser l'objectif"
                  onClick={() =>
                    setGoal((g) => Math.max(10, Math.round((g - 0.5) * 4) / 4))
                  }
                  className="flex h-[30px] w-[30px] items-center justify-center rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="tabular-nums min-w-[48px] text-center text-[15px] font-semibold text-[var(--text-primary)]">
                  {formatFrenchNumber(goal)}
                </span>
                <button
                  type="button"
                  aria-label="Monter l'objectif"
                  onClick={() =>
                    setGoal((g) => Math.min(20, Math.round((g + 0.5) * 4) / 4))
                  }
                  className="flex h-[30px] w-[30px] items-center justify-center rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="mt-3">{renderGoalResult()}</div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Il te faut combien ?"
      className="flex flex-col gap-3 rounded-[14px] bg-[var(--bg-surface)] p-4"
    >
      <div className="flex items-center gap-2.5">
        <Target className="h-5 w-5 text-[var(--tint-text)]" />
        <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
          Il te faut combien ?
        </h2>
      </div>

      <SegmentedControl
        size="sm"
        ariaLabel="Mode d'objectif"
        value={mode}
        onChange={setMode}
        options={[
          { value: "ue", label: `Valider ${target.ueCode}` },
          { value: "goal", label: "Moyenne visée" },
        ]}
      />

      {mode === "ue" ? (
        <div>
          <div className="flex items-baseline gap-1">
            {ueAlreadySafe ? (
              <span className="text-[32px] font-bold text-[var(--status-success)]">
                Déjà acquis
              </span>
            ) : ueOutOfReach ? (
              <span className="text-[32px] font-bold text-[var(--tint-text)]">
                Hors de portée
              </span>
            ) : (
              <>
                <span className="tabular-nums text-[40px] font-bold leading-none tracking-[-0.01em] text-[var(--text-primary)]">
                  {formatFrenchNumber(needUeClamped)}
                </span>
                <span className="text-[17px] text-[var(--text-secondary)]">
                  /20
                </span>
              </>
            )}
          </div>
          <p className="mt-1 text-[14px] leading-[1.4] text-[var(--text-secondary)]">
            minimum sur {targetLabel} pour valider {target.ueCode} et ses{" "}
            {target.ue.ects} ECTS.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[15px] text-[var(--text-secondary)]">
              Moyenne générale visée
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Baisser l'objectif"
                onClick={() =>
                  setGoal((g) => Math.max(10, Math.round((g - 0.5) * 4) / 4))
                }
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-fill)] text-[var(--text-primary)] cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="tabular-nums min-w-[54px] text-center text-[19px] font-semibold text-[var(--text-primary)]">
                {formatFrenchNumber(goal)}
              </span>
              <button
                type="button"
                aria-label="Monter l'objectif"
                onClick={() =>
                  setGoal((g) => Math.min(20, Math.round((g + 0.5) * 4) / 4))
                }
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-fill)] text-[var(--text-primary)] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
          {renderGoalResult()}
        </div>
      )}
    </section>
  );
}

function UeSectionCard({
  ue,
  ueIndex,
  isDesktop,
  isExpanded,
  onToggle,
  isSimulatorMode,
  drafts,
  overrides,
  extraNotes,
  onOverrideChange,
  onAddExtra,
  onUpdateExtra,
  onRemoveExtra,
}: {
  ue: ComputedUe;
  ueIndex: number;
  isDesktop: boolean;
  isExpanded: boolean;
  onToggle: () => void;
  isSimulatorMode: boolean;
  drafts: Record<string, string>;
  overrides: Record<string, number | null>;
  extraNotes: ExtraSimNote[];
  onOverrideChange: (evalId: string, raw: string) => void;
  onAddExtra: (ueName: string) => void;
  onUpdateExtra: (id: string, patch: Partial<ExtraSimNote>) => void;
  onRemoveExtra: (id: string) => void;
}) {
  const palette = getUePalette(ueIndex);
  const ueCode = getUeShortCode(ue.ue, ueIndex);
  const ueTitle = getUeDisplayName(ue.ue);

  const flatRows = useMemo(() => {
    const rows: {
      matiereName: string;
      matiereCoeff: number;
      matiereRetake: boolean;
      matiereElim: boolean;
      ev: ComputedEvaluation;
      isExtra: boolean;
    }[] = [];
    for (const m of ue.matieres) {
      const isExtra = m.name.startsWith("__extra_");
      for (const ev of m.evaluations) {
        rows.push({
          matiereName: m.name,
          matiereCoeff: m.coeff,
          matiereRetake: m.retakeApplied,
          matiereElim: m.isEliminatory,
          ev,
          isExtra,
        });
      }
    }
    return rows;
  }, [ue.matieres]);

  const statusMeta = ue.isValidated
    ? {
        label: "Validée",
        sub: `${ue.ects} ECTS, validée`,
        pillCls:
          "bg-[var(--status-success-soft)] text-[var(--status-success)]",
        textCls: "text-[var(--status-success)]",
      }
    : ue.isComplete
      ? {
          label: "Non validée",
          sub: `${ue.ects} ECTS, non validée`,
          pillCls: "bg-[var(--status-danger-soft)] text-[var(--tint-text)]",
          textCls: "text-[var(--tint-text)]",
        }
      : {
          label: "En cours",
          sub: `${ue.ects} ECTS, en cours`,
          pillCls:
            "bg-[var(--status-warning-soft)] text-[var(--status-warning)]",
          textCls: "text-[var(--status-warning)]",
        };

  return (
    <section
      aria-label={ue.ue}
      className="surface-card overflow-hidden rounded-[14px] md:rounded-[12px]"
    >
      {/* UE Header */}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-elevated)]/70 md:bg-[var(--bg-elevated)] cursor-pointer"
      >
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-[13px] font-bold md:h-9 md:w-9 md:rounded-[9px] ${palette.bg} ${palette.text}`}
        >
          {ueCode}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)] [overflow-wrap:anywhere]">
              {ue.ue.toLowerCase().startsWith("ue") ? ue.ue : `${ueCode} · ${ueTitle}`}
            </h2>
            {ue.retakeApplied && (
              <span className="rounded-full bg-[var(--status-warning-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--status-warning)]">
                Plafonnée à 10
              </span>
            )}
            {ue.hasEliminatoryNote && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-danger-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--tint-text)]">
                <AlertTriangle className="h-3 w-3" />
                Note &lt; 6
              </span>
            )}
          </div>
          <div className={`mt-0.5 text-[13px] md:hidden ${statusMeta.textCls}`}>
            {statusMeta.sub}
          </div>
          <div className="mt-0.5 hidden text-[13px] text-[var(--text-secondary)] md:block">
            {ue.ects} ECTS, {ue.matieres.filter((m) => !m.name.startsWith("__extra_")).length}{" "}
            module{ue.matieres.filter((m) => !m.name.startsWith("__extra_")).length > 1 ? "s" : ""}
          </div>
        </div>

        <span
          className={`hidden rounded-full px-2.5 py-0.5 text-[12px] font-semibold md:inline-flex ${statusMeta.pillCls}`}
        >
          {statusMeta.label}
        </span>

        <div className="flex shrink-0 items-center gap-2">
          <div className="text-right">
            {ue.moyenne !== null ? (
              <span className="tabular-nums text-[22px] font-bold text-[var(--text-primary)] md:text-[23px]">
                {formatFrenchNumber(ue.moyenne)}
              </span>
            ) : (
              <span className="text-[22px] font-bold text-[var(--text-tertiary)]">
                —
              </span>
            )}
            <span className="block text-[12px] text-[var(--text-secondary)] md:inline md:ml-0.5">
              /20
            </span>
          </div>
          {isExpanded ? (
            <ChevronUp className="h-4 w-4 text-[var(--text-tertiary)]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--text-tertiary)]" />
          )}
        </div>
      </button>

      {/* Expanded Body */}
      {isExpanded && (
        <div className="border-t border-[var(--border-subtle)] md:border-[var(--border-desktop)]">
          {/* Desktop Table View (Normal Mode) */}
          {isDesktop && !isSimulatorMode && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--border-desktop)] text-[13px] text-[var(--text-secondary)]">
                    <th className="px-4 py-2 font-medium">Module / Épreuve</th>
                    <th className="px-3 py-2 font-medium">Coef</th>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium">
                      Position dans la promo
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      Moy. promo
                    </th>
                    <th className="px-4 py-2 text-right font-medium">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {flatRows
                    .filter((r) => !r.isExtra)
                    .map((row) => {
                      const { ev } = row;
                      const showMatiereSub =
                        row.matiereName.toLowerCase() !==
                        ev.name.toLowerCase();
                      return (
                        <tr
                          key={ev.id}
                          className="border-b border-[var(--border-row)] text-[14px] last:border-b-0 hover:bg-[var(--bg-elevated)]/50"
                        >
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span
                                aria-hidden="true"
                                className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px] bg-[var(--bg-fill)] ${palette.text}`}
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 font-medium text-[var(--text-primary)]">
                                  <span>{ev.name}</span>
                                  {ev.source === "retake" && (
                                    <span className="rounded bg-[var(--status-warning-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--status-warning)]">
                                      Rattrapage
                                    </span>
                                  )}
                                  {row.matiereElim && (
                                    <span className="rounded bg-[var(--status-danger-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--tint-text)]">
                                      &lt; 6
                                    </span>
                                  )}
                                </div>
                                {showMatiereSub && (
                                  <div className="text-[12px] text-[var(--text-secondary)]">
                                    {row.matiereName}
                                  </div>
                                )}
                                {ev.comments && (
                                  <div className="text-[12px] italic text-[var(--text-secondary)]">
                                    « {ev.comments} »
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-[var(--text-secondary)]">
                            {ev.coeff}
                          </td>
                          <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-[var(--text-secondary)]">
                            {ev.date || "—"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            {ev.classStats ? (
                              <ClassRangeBar
                                stats={ev.classStats}
                                studentNote={ev.effectiveNote}
                                compact
                              />
                            ) : ev.source === "missing" ? (
                              <span className="text-[13px] text-[var(--status-warning)]">
                                À venir
                              </span>
                            ) : (
                              <span className="text-[13px] text-[var(--text-tertiary)]">
                                —
                              </span>
                            )}
                          </td>
                          <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-right text-[var(--text-secondary)]">
                            {ev.classStats?.avg !== null &&
                            ev.classStats?.avg !== undefined
                              ? formatFrenchNumber(ev.classStats.avg)
                              : "—"}
                          </td>
                          <td className="tabular-nums whitespace-nowrap px-4 py-2.5 text-right">
                            {ev.effectiveNote !== null ? (
                              <span
                                className={`font-semibold ${
                                  ev.effectiveNote < 6
                                    ? "text-[var(--tint-text)]"
                                    : ev.effectiveNote >= 14
                                      ? "text-[var(--status-success)]"
                                      : "text-[var(--text-primary)]"
                                }`}
                              >
                                {formatFrenchNumber(ev.effectiveNote)}
                              </span>
                            ) : (
                              <span className="text-[var(--text-tertiary)]">
                                —
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}

          {/* Desktop Simulation Table */}
          {isDesktop && isSimulatorMode && (
            <div>
              <div className="grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_90px_124px] gap-3 border-b border-[var(--border-desktop)] px-4 py-2 text-[13px] font-medium text-[var(--text-secondary)]">
                <span>Module / Épreuve</span>
                <span>Coefficient</span>
                <span className="text-right">Réelle</span>
                <span className="text-right">Simulée</span>
              </div>

              {flatRows
                .filter((r) => !r.isExtra)
                .map(({ ev, matiereName }) => {
                  const draftVal = drafts[ev.id];
                  const ovVal = overrides[ev.id];
                  const displayVal =
                    draftVal !== undefined
                      ? draftVal
                      : ovVal !== undefined && ovVal !== null
                        ? String(ovVal)
                        : "";
                  const isModified =
                    ovVal !== undefined &&
                    ovVal !== null &&
                    (ev.apiNote === null || Math.abs(ovVal - ev.apiNote) > 0.001);

                  return (
                    <div
                      key={ev.id}
                      className="grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_90px_124px] items-center gap-3 border-b border-[var(--border-row)] px-4 py-2.5 text-[14px]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px] bg-[var(--bg-fill)] ${palette.text}`}
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--text-primary)]">
                            {ev.name}
                          </div>
                          {matiereName.toLowerCase() !== ev.name.toLowerCase() && (
                            <div className="truncate text-[12px] text-[var(--text-secondary)]">
                              {matiereName}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="text-[var(--text-secondary)]">
                        coef {ev.coeff}
                      </span>
                      <span className="tabular-nums text-right text-[var(--text-secondary)]">
                        {ev.apiNote !== null
                          ? formatFrenchNumber(ev.apiNote)
                          : "à venir"}
                      </span>
                      <div className="flex justify-end">
                        <label htmlFor={`sim-d-${ev.id}`} className="sr-only">
                          Note simulée pour {ev.name}
                        </label>
                        <input
                          id={`sim-d-${ev.id}`}
                          type="text"
                          inputMode="decimal"
                          placeholder={
                            ev.apiNote !== null
                              ? formatFrenchNumber(ev.apiNote)
                              : "—"
                          }
                          value={displayVal}
                          onChange={(e) =>
                            onOverrideChange(ev.id, e.target.value)
                          }
                          className={`tabular-nums h-[34px] w-[96px] rounded-[9px] border-[1.5px] bg-[var(--bg-fill)] px-2.5 text-right text-[14px] font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none ${
                            isModified
                              ? "border-[#E70021]"
                              : "border-transparent"
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}

              {/* Extra Added Simulated Notes (Desktop) */}
              {extraNotes.map((ex) => (
                <div
                  key={ex.id}
                  className="grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_90px_124px] items-center gap-3 border-b border-[var(--border-row)] bg-[#FFFBFB] px-4 py-2.5 text-[14px] dark:bg-[#3D0F16]/30"
                >
                  <div className="flex items-center gap-2 font-medium text-[var(--tint-text)]">
                    <button
                      type="button"
                      onClick={() => onRemoveExtra(ex.id)}
                      aria-label="Retirer cette note"
                      className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                    <span>{ex.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <button
                      type="button"
                      aria-label="Baisser le coefficient"
                      onClick={() =>
                        onUpdateExtra(ex.id, {
                          coeff: Math.max(1, ex.coeff - 1),
                        })
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="tabular-nums min-w-[44px] text-center text-[13px]">
                      coef {ex.coeff}
                    </span>
                    <button
                      type="button"
                      aria-label="Monter le coefficient"
                      onClick={() =>
                        onUpdateExtra(ex.id, {
                          coeff: Math.min(10, ex.coeff + 1),
                        })
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <span className="text-right text-[var(--text-secondary)]">
                    nouvelle
                  </span>
                  <div className="flex justify-end">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Note ajoutée simulée"
                      placeholder="—"
                      value={ex.rawValue}
                      onChange={(e) =>
                        onUpdateExtra(ex.id, { rawValue: e.target.value })
                      }
                      className="tabular-nums h-[34px] w-[96px] rounded-[9px] border-[1.5px] border-[#E70021] bg-[var(--bg-fill)] px-2.5 text-right text-[14px] font-semibold text-[var(--text-primary)] focus:outline-none"
                    />
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => onAddExtra(ue.ue)}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px] font-medium text-[var(--tint-text)] transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Ajouter une note simulée</span>
              </button>
            </div>
          )}

          {/* Mobile List View (Normal & Simulator) */}
          {!isDesktop && (
          <div className="divide-y divide-[var(--border-subtle)]/70">
            {flatRows
              .filter((r) => !r.isExtra)
              .map(({ ev, matiereName }) => {
                const draftVal = drafts[ev.id];
                const ovVal = overrides[ev.id];
                const displayVal =
                  draftVal !== undefined
                    ? draftVal
                    : ovVal !== undefined && ovVal !== null
                      ? String(ovVal)
                      : "";
                const isModified =
                  ovVal !== undefined &&
                  ovVal !== null &&
                  (ev.apiNote === null || Math.abs(ovVal - ev.apiNote) > 0.001);

                return (
                  <div key={ev.id} className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-fill)] ${palette.text}`}
                      >
                        <BookOpen className="h-4 w-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="text-[16px] font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                          {ev.name}
                        </div>
                        <div className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                          {[
                            matiereName.toLowerCase() !== ev.name.toLowerCase()
                              ? matiereName
                              : "",
                            `coef ${ev.coeff}`,
                            ev.date,
                            ev.source === "retake" ? "Rattrapage" : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </div>

                      {isSimulatorMode ? (
                        <div className="flex shrink-0 flex-col items-end gap-0.5">
                          <label htmlFor={`sim-m-${ev.id}`} className="sr-only">
                            Note simulée pour {ev.name}
                          </label>
                          <input
                            id={`sim-m-${ev.id}`}
                            type="text"
                            inputMode="decimal"
                            placeholder={
                              ev.apiNote !== null
                                ? formatFrenchNumber(ev.apiNote)
                                : "—"
                            }
                            value={displayVal}
                            onChange={(e) =>
                              onOverrideChange(ev.id, e.target.value)
                            }
                            className={`tabular-nums h-[38px] w-[78px] rounded-[9px] border-[1.5px] bg-[var(--bg-fill)] px-2.5 text-right text-[16px] font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none ${
                              isModified
                                ? "border-[#E70021]"
                                : "border-transparent"
                            }`}
                          />
                          <span
                            className={`text-[11px] ${
                              isModified
                                ? "text-[var(--tint-text)]"
                                : "text-[var(--text-secondary)]"
                            }`}
                          >
                            {ev.apiNote === null
                              ? isModified
                                ? "simulée"
                                : "à venir"
                              : isModified
                                ? `réelle ${formatFrenchNumber(ev.apiNote)}`
                                : "réelle"}
                          </span>
                        </div>
                      ) : (
                        <div className="flex shrink-0 flex-col items-end">
                          {ev.effectiveNote !== null ? (
                            <span
                              className={`tabular-nums text-[19px] font-semibold ${
                                ev.effectiveNote < 6
                                  ? "text-[var(--tint-text)]"
                                  : ev.effectiveNote >= 14
                                    ? "text-[var(--status-success)]"
                                    : "text-[var(--text-primary)]"
                              }`}
                            >
                              {formatFrenchNumber(ev.effectiveNote)}
                            </span>
                          ) : (
                            <span className="text-[19px] font-semibold text-[var(--text-tertiary)]">
                              —
                            </span>
                          )}
                          {ev.classStats?.avg !== null &&
                          ev.classStats?.avg !== undefined ? (
                            <span className="tabular-nums text-[12px] text-[var(--text-secondary)]">
                              moy. promo {formatFrenchNumber(ev.classStats.avg)}
                            </span>
                          ) : ev.source === "missing" ? (
                            <span className="text-[12px] text-[var(--status-warning)]">
                              à venir
                            </span>
                          ) : null}
                        </div>
                      )}
                    </div>

                    {!isSimulatorMode && ev.classStats && (
                      <ClassRangeBar
                        stats={ev.classStats}
                        studentNote={ev.effectiveNote}
                      />
                    )}
                  </div>
                );
              })}

            {/* Extra Simulated Notes (Mobile) */}
            {isSimulatorMode &&
              extraNotes.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center gap-2.5 px-4 py-3"
                >
                  <button
                    type="button"
                    onClick={() => onRemoveExtra(ex.id)}
                    aria-label="Retirer cette note"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E70021] text-white cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" strokeWidth={2.6} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="text-[16px] text-[var(--tint-text)]">
                      {ex.label}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)]">
                      <button
                        type="button"
                        aria-label="Baisser le coefficient"
                        onClick={() =>
                          onUpdateExtra(ex.id, {
                            coeff: Math.max(1, ex.coeff - 1),
                          })
                        }
                        className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[var(--bg-fill)] text-[var(--text-primary)] cursor-pointer"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="tabular-nums min-w-[44px] text-center">
                        coef {ex.coeff}
                      </span>
                      <button
                        type="button"
                        aria-label="Monter le coefficient"
                        onClick={() =>
                          onUpdateExtra(ex.id, {
                            coeff: Math.min(10, ex.coeff + 1),
                          })
                        }
                        className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[var(--bg-fill)] text-[var(--text-primary)] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Note simulée"
                    placeholder="—"
                    value={ex.rawValue}
                    onChange={(e) =>
                      onUpdateExtra(ex.id, { rawValue: e.target.value })
                    }
                    className="tabular-nums h-[38px] w-[78px] shrink-0 rounded-[9px] border-[1.5px] border-[#E70021] bg-[var(--bg-fill)] px-2.5 text-right text-[16px] font-semibold text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              ))}

            {isSimulatorMode && (
              <button
                type="button"
                onClick={() => onAddExtra(ue.ue)}
                className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-[16px] text-[var(--tint-text)] cursor-pointer"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--status-success-fill)] text-white">
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
                </span>
                <span>Ajouter une note</span>
              </button>
            )}
          </div>
          )}
        </div>
      )}
    </section>
  );
}

export default function NotesPage() {
  const {
    token,
    isDemo,
    isAuthenticated,
    isLoading,
    lastUpdated,
    handleAuthError,
  } = useAuth();

  const [fetchedNotations, setFetchedNotations] = useState<Notation[]>([]);
  const [fetchedClassNotations, setFetchedClassNotations] = useState<
    ClassNotation[]
  >([]);
  const [isFetching, setIsFetching] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const savedCursus = useSavedCursus();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [isSimulatorMode, setIsSimulatorMode] = useState(false);
  const [showRattrapages, setShowRattrapages] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, number | null>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [extraNotes, setExtraNotes] = useState<ExtraSimNote[]>([]);
  const [activeTab, setActiveTab] = useState<"maquette" | "all">("maquette");
  const [searchQuery, setSearchQuery] = useState("");
  const [collapsedUes, setCollapsedUes] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;

    let cancelled = false;
    const load = async () => {
      const notationsKey = getCacheKey("notations");
      const classKey = getCacheKey("class_notations");
      const cachedNotations = getCachedEntry<Notation[]>(notationsKey);
      const cachedClass = getCachedEntry<ClassNotation[]>(classKey);

      if (cachedNotations) setFetchedNotations(cachedNotations.data);
      if (cachedClass) setFetchedClassNotations(cachedClass.data);

      const hasFullCache = Boolean(cachedNotations && cachedClass);
      const hasAnyCache = Boolean(cachedNotations || cachedClass);
      setIsFetching(!hasFullCache);
      setIsRevalidating(false);
      setError(null);

      const onBgError = (err: unknown) => {
        if (!cancelled) handleAuthError(err);
      };

      try {
        const [notationsRes, classRes] = await Promise.all([
          fetchWithSWR(
            notationsKey,
            CACHE_TTL.NOTATIONS,
            () => isenApi.getNotations(token),
            {
              onRevalidate: ({ data, changed }) => {
                if (!cancelled && changed) setFetchedNotations(data);
              },
              onRevalidateError: onBgError,
            }
          ),
          fetchWithSWR(
            classKey,
            CACHE_TTL.CLASS_NOTATIONS,
            () => isenApi.getClassNotations(token),
            {
              onRevalidate: ({ data, changed }) => {
                if (!cancelled && changed) setFetchedClassNotations(data);
              },
              onRevalidateError: onBgError,
            }
          ),
        ]);
        if (!cancelled) {
          if (!cachedNotations) setFetchedNotations(notationsRes.data);
          if (!cachedClass) setFetchedClassNotations(classRes.data);
          const bgPromises: Promise<void>[] = [];
          if (notationsRes.isRevalidating && notationsRes.revalidationPromise) {
            bgPromises.push(notationsRes.revalidationPromise);
          }
          if (classRes.isRevalidating && classRes.revalidationPromise) {
            bgPromises.push(classRes.revalidationPromise);
          }
          if (bgPromises.length > 0) {
            setIsRevalidating(true);
            void Promise.allSettled(bgPromises).finally(() => {
              if (!cancelled) setIsRevalidating(false);
            });
          }
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled && !hasAnyCache) {
          setError(
            err instanceof IsenApiError
              ? err.message
              : "Impossible de charger les notes."
          );
        }
      } finally {
        if (!cancelled) setIsFetching(false);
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
    lastUpdated.notations,
    lastUpdated.classNotations,
    retryTick,
    handleAuthError,
  ]);

  const notations = useMemo(
    () => (isDemo ? DEMO_NOTATIONS : fetchedNotations),
    [isDemo, fetchedNotations]
  );
  const classNotations = useMemo(
    () => (isDemo ? DEMO_CLASS_NOTATIONS : fetchedClassNotations),
    [isDemo, fetchedClassNotations]
  );

  const detectedCursus = useMemo(
    () => autoDetectCursus(notations),
    [notations]
  );

  const activeSelection = useMemo(
    () => resolveActiveCursus(savedCursus, detectedCursus),
    [savedCursus, detectedCursus]
  );

  const semesters = useMemo(
    () => getSemesters(activeSelection.year),
    [activeSelection.year]
  );

  const handleSemesterChange = (nextSem: string) => {
    const nextMajors = getMajors(activeSelection.year, nextSem);
    const nextMajor = nextMajors.includes(activeSelection.major)
      ? activeSelection.major
      : (nextMajors.find(
          (m) =>
            m.includes(activeSelection.major) ||
            activeSelection.major.includes(m)
        ) ??
          nextMajors[0] ??
          "");
    const next: StructureSelection = {
      year: activeSelection.year,
      semester: nextSem,
      major: nextMajor,
    };
    saveCursus(next);
    setOverrides({});
    setDrafts({});
    setExtraNotes([]);
  };

  const baseStructure = useMemo(
    () =>
      getStructure(
        activeSelection.year,
        activeSelection.semester,
        activeSelection.major
      ),
    [activeSelection]
  );

  // Merge extra simulated notes non-destructively into a structure copy when simulator is active
  const { effectiveStructure, effectiveOverrides } = useMemo(() => {
    if (!isSimulatorMode || extraNotes.length === 0) {
      return {
        effectiveStructure: baseStructure,
        effectiveOverrides: isSimulatorMode ? overrides : undefined,
      };
    }

    const extraOverrides: Record<string, number | null> = { ...overrides };
    const nextStruct: UeConfig[] = baseStructure.map((ue, ui) => {
      const ueExtras = extraNotes.filter((e) => e.ueName === ue.ue);
      if (ueExtras.length === 0) return ue;
      const validExtras = ueExtras
        .map((ex) => ({ ex, num: parseDecimalInput(ex.rawValue) }))
        .filter(
          (item): item is { ex: ExtraSimNote; num: number } =>
            item.num !== null
        );
      if (validExtras.length === 0) return ue;
      const baseLen = ue.matieres.length;
      const addedMatieres = validExtras.map(({ ex, num }, idx) => {
        const mi = baseLen + idx;
        const evalId = `${ui}:${mi}:0:${ex.id}`;
        extraOverrides[evalId] = num;
        return {
          name: `__extra_${ex.id}`,
          coeff_matiere: ex.coeff,
          evaluations: [{ name: ex.label, code: ex.id, coeff: 1 }],
        };
      });
      return {
        ...ue,
        matieres: [...ue.matieres, ...addedMatieres],
      };
    });

    return {
      effectiveStructure: nextStruct,
      effectiveOverrides: extraOverrides,
    };
  }, [baseStructure, isSimulatorMode, overrides, extraNotes]);

  const realResult = useMemo(
    () =>
      computeGrades(baseStructure, {
        notations,
        classNotations,
        showRattrapages,
        semesterFilter: activeSelection.semester,
      }),
    [baseStructure, notations, classNotations, showRattrapages, activeSelection.semester]
  );

  const result = useMemo(
    () =>
      computeGrades(effectiveStructure, {
        notations,
        classNotations,
        overrides: effectiveOverrides,
        showRattrapages,
        semesterFilter: activeSelection.semester,
      }),
    [
      effectiveStructure,
      notations,
      classNotations,
      effectiveOverrides,
      showRattrapages,
      activeSelection.semester,
    ]
  );

  const simDelta = useMemo(() => {
    if (
      !isSimulatorMode ||
      result.stats.moyenne === null ||
      realResult.stats.moyenne === null
    ) {
      return undefined;
    }
    return result.stats.moyenne - realResult.stats.moyenne;
  }, [isSimulatorMode, result.stats.moyenne, realResult.stats.moyenne]);

  const simDiffList = useMemo(() => {
    if (!isSimulatorMode) return [];
    const items: { id: string; name: string; from: string; to: string }[] = [];
    for (const ue of result.ues) {
      for (const m of ue.matieres) {
        if (m.name.startsWith("__extra_")) continue;
        for (const ev of m.evaluations) {
          const ov = overrides[ev.id];
          if (ov !== undefined && ov !== null) {
            const changed =
              ev.apiNote === null || Math.abs(ov - ev.apiNote) > 0.001;
            if (changed) {
              items.push({
                id: ev.id,
                name: ev.name,
                from:
                  ev.apiNote !== null
                    ? formatFrenchNumber(ev.apiNote)
                    : "à venir",
                to: formatFrenchNumber(ov),
              });
            }
          }
        }
      }
    }
    for (const ex of extraNotes) {
      const val = parseDecimalInput(ex.rawValue);
      if (val !== null) {
        items.push({
          id: ex.id,
          name: `${ex.label} (${getUeShortCode(ex.ueName, 0)})`,
          from: "nouvelle",
          to: formatFrenchNumber(val),
        });
      }
    }
    return items;
  }, [isSimulatorMode, result.ues, overrides, extraNotes]);

  const handleOverrideChange = (evalId: string, raw: string) => {
    const normalized = raw.trim().replace(",", ".");
    if (normalized === "") {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[evalId];
        return next;
      });
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[evalId];
        return next;
      });
      return;
    }

    if (!/^\d*\.?\d*$/.test(normalized)) return;

    if (normalized === "." || normalized.endsWith(".")) {
      const prefixNum =
        normalized === "." ? 0 : Number(normalized.slice(0, -1));
      if (Number.isFinite(prefixNum) && prefixNum >= 0 && prefixNum <= 20) {
        setDrafts((prev) => ({ ...prev, [evalId]: raw }));
      }
      return;
    }

    const num = Number(normalized);
    if (Number.isFinite(num) && num >= 0 && num <= 20) {
      setDrafts((prev) => ({ ...prev, [evalId]: raw }));
      setOverrides((prev) => ({ ...prev, [evalId]: num }));
    }
  };

  const handleAddExtra = (ueName: string) => {
    const count = extraNotes.filter((e) => e.ueName === ueName).length + 1;
    setExtraNotes((prev) => [
      ...prev,
      {
        id: `extra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ueName,
        label: `Note simulée ${count}`,
        coeff: 1,
        rawValue: "",
      },
    ]);
  };

  const handleUpdateExtra = (id: string, patch: Partial<ExtraSimNote>) => {
    setExtraNotes((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveExtra = (id: string) => {
    setExtraNotes((prev) => prev.filter((item) => item.id !== id));
  };

  const handleResetSimulator = () => {
    setOverrides({});
    setDrafts({});
    setExtraNotes([]);
  };

  const classAvgMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const cn of classNotations) {
      const avg = parseGradeValue(cn.average ?? cn.avg ?? cn.classAverage);
      if (avg !== null && cn.code) {
        map.set(cn.code.trim(), avg);
        map.set(stripYearPrefix(cn.code.trim()), avg);
      }
    }
    return map;
  }, [classNotations]);

  const sortedFilteredNotations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...notations]
      .sort((a, b) => parseFrenchDateMs(b.date) - parseFrenchDateMs(a.date))
      .filter((n) => {
        if (!q) return true;
        const name = typeof n.name === "string" ? n.name : "";
        const code = typeof n.code === "string" ? n.code : "";
        const comments = typeof n.comments === "string" ? n.comments : "";
        const teachers = Array.isArray(n.teachers) ? n.teachers : [];
        return (
          name.toLowerCase().includes(q) ||
          code.toLowerCase().includes(q) ||
          comments.toLowerCase().includes(q) ||
          teachers.some(
            (t) => typeof t === "string" && t.toLowerCase().includes(q)
          )
        );
      });
  }, [notations, searchQuery]);

  const validatedUeCount = result.ues.filter((u) => u.isValidated).length;
  const creditUeCount = result.ues.filter((u) => u.ects > 0).length;
  const ectsDiff = result.stats.ects - realResult.stats.ects;
  const hasSimChanges = simDiffList.length > 0;

  return (
    <AppShell title="Notes & Moyenne" isRefreshing={isRevalidating}>
      <div className="space-y-5 md:space-y-6">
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

        {/* ==================== HEADER & SUMMARY ==================== */}
        {isSimulatorMode ? (
          /* SIMULATOR HEADER (Mobile + Desktop v5) */
          !isDesktop ? (
            /* Mobile Sticky Simulator Header */
            <div className="space-y-3">
              <div className="grid h-11 grid-cols-3 items-center">
                <button
                  type="button"
                  onClick={() => setIsSimulatorMode(false)}
                  className="inline-flex items-center gap-0.5 justify-self-start text-[16px] text-[var(--tint-text)] cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                  <span>Notes</span>
                </button>
                <h1 className="justify-self-center text-[17px] font-semibold text-[var(--text-primary)]">
                  Simulation
                </h1>
                <button
                  type="button"
                  onClick={handleResetSimulator}
                  className="justify-self-end text-[15px] text-[var(--tint-text)] cursor-pointer"
                >
                  Réinitialiser
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-[14px] bg-[var(--bg-surface)] px-3.5 py-3">
                  <div className="text-[13px] text-[var(--text-secondary)]">
                    Moyenne simulée
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="tabular-nums text-[28px] font-bold leading-none text-[var(--text-primary)]">
                      {result.stats.moyenne !== null
                        ? formatFrenchNumber(result.stats.moyenne)
                        : "—"}
                    </span>
                    <span className="text-[14px] text-[var(--text-secondary)]">
                      /20
                    </span>
                  </div>
                  <div className="mt-1 text-[12px] tabular-nums">
                    {simDelta !== undefined && Math.abs(simDelta) >= 0.005 ? (
                      <span
                        className={`font-semibold ${
                          simDelta > 0
                            ? "text-[var(--status-success)]"
                            : "text-[var(--tint-text)]"
                        }`}
                      >
                        {simDelta >= 0 ? "+" : ""}
                        {formatFrenchNumber(simDelta)} pts
                      </span>
                    ) : (
                      <span className="text-[var(--text-secondary)]">
                        identique
                      </span>
                    )}
                    {realResult.stats.moyenne !== null && (
                      <span className="text-[var(--text-secondary)]">
                        , réelle {formatFrenchNumber(realResult.stats.moyenne)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-[14px] bg-[var(--bg-surface)] px-3.5 py-3">
                  <div className="text-[13px] text-[var(--text-secondary)]">
                    Crédits ECTS
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="tabular-nums text-[28px] font-bold leading-none text-[var(--text-primary)]">
                      {result.stats.ects}
                    </span>
                    <span className="text-[14px] text-[var(--text-secondary)]">
                      /{result.stats.totalEcts}
                    </span>
                  </div>
                  <div
                    className={`mt-1 text-[12px] font-semibold ${
                      ectsDiff > 0
                        ? "text-[var(--status-success)]"
                        : ectsDiff < 0
                          ? "text-[var(--tint-text)]"
                          : "text-[var(--text-secondary)]"
                    }`}
                  >
                    {ectsDiff > 0
                      ? `+${ectsDiff} crédits`
                      : ectsDiff < 0
                        ? `${ectsDiff} crédits`
                        : "inchangé"}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Desktop Simulator Header */
            <div className="space-y-5">
              <div>
                <button
                  type="button"
                  onClick={() => setIsSimulatorMode(false)}
                  className="mb-2 inline-flex items-center gap-1 text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Notes</span>
                </button>
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h1 className="text-[28px] font-bold tracking-[-0.01em] text-[var(--text-primary)]">
                      Simulation du {activeSelection.semester}
                    </h1>
                    <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                      Modifie tes notes ou ajoute-en : rien n&apos;est envoyé à
                      WebAurion.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleResetSimulator}
                      className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Réinitialiser</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSimulatorMode(false)}
                      className="inline-flex h-[34px] items-center rounded-[8px] bg-[#E70021] px-3.5 text-[14px] font-medium text-white hover:bg-[var(--tint-hover)] cursor-pointer"
                    >
                      Terminer
                    </button>
                  </div>
                </div>
              </div>

              {/* 3-Column Bordered KPI Strip */}
              <section
                aria-label="Résultat de la simulation"
                className="grid grid-cols-3 overflow-hidden rounded-[12px] border border-[var(--border-desktop)] bg-[var(--bg-surface)]"
              >
                <div className="px-5 py-4">
                  <div className="text-[13px] text-[var(--text-secondary)]">
                    Moyenne simulée
                  </div>
                  <div className="mt-1.5 tabular-nums text-[28px] font-semibold text-[var(--text-primary)]">
                    {result.stats.moyenne !== null
                      ? formatFrenchNumber(result.stats.moyenne)
                      : "—"}{" "}
                    <span className="text-[14px] font-medium text-[var(--text-secondary)]">
                      /20
                    </span>
                  </div>
                  <div className="mt-1 text-[13px] tabular-nums">
                    {simDelta !== undefined && Math.abs(simDelta) >= 0.005 ? (
                      <span
                        className={`font-semibold ${
                          simDelta > 0
                            ? "text-[var(--status-success)]"
                            : "text-[var(--tint-text)]"
                        }`}
                      >
                        {simDelta >= 0 ? "+" : ""}
                        {formatFrenchNumber(simDelta)} pts
                      </span>
                    ) : (
                      <span className="text-[var(--text-secondary)]">
                        identique
                      </span>
                    )}
                    {realResult.stats.moyenne !== null && (
                      <span className="text-[var(--text-secondary)]">
                        {" "}
                        vs réelle {formatFrenchNumber(realResult.stats.moyenne)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="border-l border-[var(--border-desktop)] px-5 py-4">
                  <div className="text-[13px] text-[var(--text-secondary)]">
                    Crédits ECTS
                  </div>
                  <div className="mt-1.5 tabular-nums text-[28px] font-semibold text-[var(--text-primary)]">
                    {result.stats.ects}{" "}
                    <span className="text-[14px] font-medium text-[var(--text-secondary)]">
                      / {result.stats.totalEcts}
                    </span>
                  </div>
                  <div
                    className={`mt-1 text-[13px] font-medium ${
                      ectsDiff > 0
                        ? "text-[var(--status-success)]"
                        : ectsDiff < 0
                          ? "text-[var(--tint-text)]"
                          : "text-[var(--text-secondary)]"
                    }`}
                  >
                    {ectsDiff > 0
                      ? `+${ectsDiff} crédits`
                      : ectsDiff < 0
                        ? `${ectsDiff} crédits`
                        : "inchangé"}
                  </div>
                </div>

                <div className="border-l border-[var(--border-desktop)] px-5 py-4">
                  <div className="text-[13px] text-[var(--text-secondary)]">
                    Modifications
                  </div>
                  <div className="mt-1.5 tabular-nums text-[28px] font-semibold text-[var(--text-primary)]">
                    {simDiffList.length}
                  </div>
                  <div className="mt-1 text-[13px] text-[var(--text-secondary)]">
                    {hasSimChanges
                      ? "note(s) modifiée(s) ou ajoutée(s)"
                      : "par rapport au relevé réel"}
                  </div>
                </div>
              </section>
            </div>
          )
        ) : !isDesktop ? (
          /* NORMAL NOTES HEADER & SUMMARY — Mobile */
            <div className="space-y-4">
              <div className="flex items-end justify-between gap-3 px-1">
                <h1 className="text-[34px] font-bold leading-[1.15] tracking-[0.01em] text-[var(--text-primary)]">
                  Notes
                </h1>
                <select
                  id="select-semester-mobile"
                  aria-label="Semestre"
                  value={activeSelection.semester}
                  onChange={(e) => handleSemesterChange(e.target.value)}
                  className="h-8 rounded-full bg-[var(--bg-fill)] px-3 text-[14px] font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer"
                >
                  {semesters.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              {/* Mobile Summary Card */}
              <section
                aria-label="Résumé du semestre"
                className="overflow-hidden rounded-[14px] bg-[var(--bg-surface)]"
              >
                <div className="px-4 py-3.5">
                  <div className="flex items-center justify-between text-[14px] text-[var(--text-secondary)]">
                    <span>Moyenne générale</span>
                    <Link
                      href="/profil"
                      className="text-[13px] font-medium text-[var(--tint-text)]"
                    >
                      {activeSelection.year} · {activeSelection.major}
                    </Link>
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    {result.stats.moyenne !== null ? (
                      <SplitDecimal
                        value={result.stats.moyenne}
                        intClassName="text-[40px] font-bold leading-none tracking-[-0.01em] text-[var(--text-primary)]"
                        decClassName="text-[28px]"
                      />
                    ) : (
                      <span className="text-[40px] font-bold leading-none text-[var(--text-tertiary)]">
                        —
                      </span>
                    )}
                    <span className="text-[17px] text-[var(--text-secondary)]">
                      /20
                    </span>
                  </div>
                </div>
                <div className="ml-4 h-px bg-[var(--border-subtle)]" />
                <div className="px-4 py-3.5">
                  <EctsSegmentedBar
                    ues={result.ues}
                    ects={result.stats.ects}
                    totalEcts={result.stats.totalEcts}
                  />
                </div>
              </section>

              {/* Mobile Simulator CTA Button + Rattrapage Switch */}
              <div className="flex gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isSimulatorMode}
                  onClick={() => {
                    setActiveTab("maquette");
                    setIsSimulatorMode(true);
                  }}
                  className="flex h-[48px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-[var(--bg-surface)] text-[16px] font-semibold text-[var(--tint-text)] cursor-pointer"
                >
                  <SlidersHorizontal className="h-[18px] w-[18px]" />
                  <span>Simulateur</span>
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showRattrapages}
                  onClick={() => setShowRattrapages((p) => !p)}
                  className={`flex h-[48px] items-center justify-center gap-1.5 rounded-[12px] px-4 text-[14px] font-semibold transition-colors cursor-pointer ${
                    showRattrapages
                      ? "bg-[var(--status-warning-fill)] text-white"
                      : "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                  }`}
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Rattrapages</span>
                </button>
              </div>

              {activeTab === "maquette" && (
                <TargetCalculatorCard ues={result.ues} variant="mobile" />
              )}
            </div>
        ) : (
            /* Desktop Header + Hero Stats */
            <div className="space-y-6">
              <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-[28px] font-bold tracking-[-0.01em] text-[var(--text-primary)]">
                    Notes
                  </h1>
                  <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                    {activeSelection.year}, {activeSelection.major} ·{" "}
                    <Link
                      href="/profil"
                      className="font-medium text-[var(--tint-text)] hover:underline"
                    >
                      Modifier le cursus
                    </Link>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    id="select-semester"
                    aria-label="Semestre"
                    value={activeSelection.semester}
                    onChange={(e) => handleSemesterChange(e.target.value)}
                    className="h-[34px] rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[14px] font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none cursor-pointer"
                  >
                    {semesters.map((s) => (
                      <option key={s} value={s}>
                        Semestre {s}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={showRattrapages}
                    onClick={() => setShowRattrapages((p) => !p)}
                    className={`inline-flex h-[34px] items-center gap-1.5 rounded-[8px] border px-3 text-[14px] font-medium transition-colors cursor-pointer ${
                      showRattrapages
                        ? "border-[var(--status-warning-fill)] bg-[var(--status-warning-soft)] text-[var(--status-warning)]"
                        : "border-[var(--border-desktop)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    }`}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Rattrapages</span>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isSimulatorMode}
                    onClick={() => {
                      setActiveTab("maquette");
                      setIsSimulatorMode(true);
                    }}
                    className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] bg-[#E70021] px-3.5 text-[14px] font-medium text-white transition-colors hover:bg-[var(--tint-hover)] cursor-pointer"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    <span>Simulateur de notes</span>
                  </button>
                </div>
              </header>

              {/* Desktop Hero Stats Row */}
              <section
                aria-label="Moyenne et crédits"
                className="flex flex-wrap items-end gap-12 border-b border-[var(--border-desktop)] pb-6"
              >
                <div>
                  <div className="text-[14px] text-[var(--text-secondary)]">
                    Moyenne générale du {activeSelection.semester}
                  </div>
                  <div className="mt-1 tabular-nums text-[40px] font-bold leading-[1.1] tracking-[-0.02em] text-[var(--text-primary)]">
                    {result.stats.moyenne !== null
                      ? formatFrenchNumber(result.stats.moyenne)
                      : "—"}
                    <span className="text-[16px] font-medium text-[var(--text-secondary)]">
                      {" "}
                      /20
                    </span>
                  </div>
                </div>

                <div className="max-w-[440px] flex-1 basis-[280px]">
                  <EctsSegmentedBar
                    ues={result.ues}
                    ects={result.stats.ects}
                    totalEcts={result.stats.totalEcts}
                  />
                  <p className="mt-2 text-[13px] text-[var(--text-secondary)]">
                    {validatedUeCount} UE validée
                    {validatedUeCount > 1 ? "s" : ""} sur {creditUeCount}.
                  </p>
                </div>
              </section>
            </div>
        )}

        {/* View Tabs (Maquette vs Toutes les notes) */}
        {!isSimulatorMode && (
          <SegmentedControl
            ariaLabel="Affichage des notes"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: "maquette", label: "Maquette" },
              {
                value: "all",
                label: `Toutes les notes (${notations.length})`,
              },
            ]}
            className="md:w-[360px]"
          />
        )}

        {/* ==================== MAIN CONTENT ==================== */}
        {isFetching && !isDemo && notations.length === 0 ? (
          <div className="space-y-3">
            <div className="h-28 animate-pulse rounded-[14px] bg-[var(--bg-surface)]" />
            <div className="h-28 animate-pulse rounded-[14px] bg-[var(--bg-surface)]" />
          </div>
        ) : activeTab === "maquette" || isSimulatorMode ? (
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
            {/* Left Main Column: UE Cards + Notes hors maquette */}
            <div className="min-w-0 flex-1 space-y-4 lg:flex-[3]">
              {result.ues.length === 0 ? (
                <div className="surface-card rounded-[14px] p-8 text-center text-[14px] text-[var(--text-secondary)]">
                  Aucune maquette disponible pour cette sélection.
                </div>
              ) : (
                result.ues.map((ue, idx) => {
                  const isExpanded = !collapsedUes[ue.ue];
                  const ueExtras = extraNotes.filter((e) => e.ueName === ue.ue);
                  return (
                    <UeSectionCard
                      key={ue.ue}
                      ue={ue}
                      ueIndex={idx}
                      isDesktop={isDesktop}
                      isExpanded={isExpanded}
                      onToggle={() =>
                        setCollapsedUes((prev) => ({
                          ...prev,
                          [ue.ue]: isExpanded,
                        }))
                      }
                      isSimulatorMode={isSimulatorMode}
                      drafts={drafts}
                      overrides={overrides}
                      extraNotes={ueExtras}
                      onOverrideChange={handleOverrideChange}
                      onAddExtra={handleAddExtra}
                      onUpdateExtra={handleUpdateExtra}
                      onRemoveExtra={handleRemoveExtra}
                    />
                  );
                })
              )}

              {/* Notes hors maquette */}
              {!isSimulatorMode && result.outsideStructure.length > 0 && (
                <section
                  aria-label="Notes hors maquette"
                  className="surface-card overflow-hidden rounded-[14px] md:rounded-[12px]"
                >
                  <div className="border-b border-[var(--border-subtle)] px-4 py-3.5 md:border-[var(--border-desktop)] md:bg-[var(--bg-elevated)]">
                    <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      Notes hors maquette ({result.outsideStructure.length})
                    </h3>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]/70">
                    {result.outsideStructure.map((item, idx) => (
                      <div key={`${item.code}-${idx}`} className="px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                              {item.name}
                            </p>
                            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                              {[
                                item.date,
                                item.code,
                                item.teachers.join(", "),
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                            {item.comments && (
                              <p className="mt-1 text-[12px] italic text-[var(--text-secondary)]">
                                « {item.comments} »
                              </p>
                            )}
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            <span className="text-[18px] font-semibold text-[var(--text-primary)]">
                              {formatFrenchNumber(item.note)}
                            </span>
                            <span className="text-[12px] text-[var(--text-secondary)]">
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
              )}

              <p className="px-2 text-[13px] leading-[1.4] text-[var(--text-secondary)] md:px-0">
                Moyenne d&apos;UE pondérée par les coefficients, moyenne
                générale pondérée par les ECTS.
              </p>
            </div>

            {/* Right Desktop Sidebar: Target Calculator OR "Ce qui change" Diff */}
            <aside className="hidden w-full shrink-0 flex-col gap-4 lg:flex lg:w-[290px]">
              {isSimulatorMode ? (
                <section className="overflow-hidden rounded-[12px] border border-[var(--border-desktop)] bg-[var(--bg-surface)]">
                  <div className="border-b border-[var(--border-desktop)] px-4 py-3.5">
                    <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                      Ce qui change
                    </h2>
                  </div>
                  {simDiffList.length === 0 ? (
                    <p className="p-4 text-[14px] text-[var(--text-secondary)]">
                      Modifie une note ou ajoute-en une pour voir l&apos;impact
                      ici.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--border-row)]">
                      {simDiffList.map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]"
                        >
                          <span className="truncate text-[var(--text-primary)]">
                            {d.name}
                          </span>
                          <span className="tabular-nums shrink-0 whitespace-nowrap">
                            <span className="text-[var(--text-secondary)]">
                              {d.from}
                            </span>{" "}
                            →{" "}
                            <span className="font-semibold text-[var(--text-primary)]">
                              {d.to}
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ) : (
                <TargetCalculatorCard ues={result.ues} variant="desktop" />
              )}
            </aside>
          </div>
        ) : (
          /* ALL GRADES CHRONOLOGICAL TAB */
          <div className="space-y-4">
            <div className="relative md:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une note, un code, un enseignant…"
                aria-label="Rechercher dans toutes les notes"
                className="h-[44px] w-full rounded-[12px] bg-[var(--bg-surface)] pr-4 pl-10 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none md:h-[38px] md:rounded-[8px] md:border md:border-[var(--border-desktop)] md:text-[14px] md:focus:border-[#E70021]"
              />
            </div>

            {sortedFilteredNotations.length === 0 ? (
              <div className="surface-card rounded-[14px] p-8 text-center text-[14px] text-[var(--text-secondary)]">
                Aucune note ne correspond à votre recherche.
              </div>
            ) : (
              <section className="surface-card overflow-hidden rounded-[14px] md:rounded-[12px]">
                <div className="divide-y divide-[var(--border-subtle)]/70">
                  {sortedFilteredNotations.map((n, idx) => {
                    const val = parseGradeValue(n.note);
                    const code = typeof n.code === "string" ? n.code.trim() : "";
                    const classAvg =
                      (code
                        ? classAvgMap.get(code) ??
                          classAvgMap.get(stripYearPrefix(code))
                        : undefined) ?? null;
                    const teachersList = Array.isArray(n.teachers)
                      ? n.teachers.filter(
                          (t): t is string =>
                            typeof t === "string" && t.trim().length > 0
                        )
                      : [];

                    return (
                      <div
                        key={`${code}-${n.date ?? ""}-${idx}`}
                        className="flex items-start justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                            {n.name || "Évaluation"}
                          </p>
                          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                            {[n.date, code, teachersList.join(", ")]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {n.comments && (
                            <p className="mt-1 text-[12px] italic text-[var(--text-secondary)]">
                              « {n.comments} »
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <span
                            className={`text-[18px] font-semibold ${
                              val !== null && val >= 14
                                ? "text-[var(--status-success)]"
                                : val !== null && val < 10
                                  ? "text-[var(--tint-text)]"
                                  : "text-[var(--text-primary)]"
                            }`}
                          >
                            {val !== null ? formatFrenchNumber(val) : n.note || "—"}
                          </span>
                          <span className="text-[12px] text-[var(--text-secondary)]">
                            {" "}
                            /20
                          </span>
                          {classAvg !== null && (
                            <p className="text-[12px] text-[var(--text-secondary)]">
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
        )}
      </div>
    </AppShell>
  );
}
