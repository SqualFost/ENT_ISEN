"use client";

import React, { useMemo, useState } from "react";
import { Minus, Plus, Target } from "lucide-react";
import { formatFrenchNumber } from "@/components/ui/AcademicWidgets";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { ComputedUe } from "@/lib/grades-engine";
import { computeTargetNeeds } from "./notes-helpers";

export function TargetCalculatorCard({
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
          <div className="text-[1.75rem] font-bold text-[var(--tint-text)] md:text-2xl">
            Hors de portée
          </div>
          <p className="mt-1 text-[0.8125rem] leading-snug text-[var(--text-secondary)]">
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
          <div className="text-[1.75rem] font-bold text-[var(--status-success)] md:text-2xl">
            Déjà acquis
          </div>
          <p className="mt-1 text-[0.8125rem] leading-snug text-[var(--text-secondary)]">
            Même avec 0/20 sur {targetLabel}.
          </p>
        </div>
      );
    }
    return (
      <div>
        <div className="tabular-nums text-3xl font-bold text-[var(--text-primary)] md:text-[1.625rem]">
          {formatFrenchNumber(target.neededForGoal)}{" "}
          <span className="text-[0.9375rem] font-normal text-[var(--text-secondary)]">
            /20
          </span>
        </div>
        <p className="mt-0.5 text-[0.8125rem] leading-snug text-[var(--text-secondary)]">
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
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Il te faut combien ?
          </h2>
        </div>

        <div className="flex flex-col gap-4 p-4">
          <div>
            <div className="text-[0.8125rem] text-[var(--text-secondary)]">
              Pour valider {target.ueCode} ({target.ue.ects} ECTS)
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              {ueAlreadySafe ? (
                <span className="text-2xl font-bold text-[var(--status-success)]">
                  Déjà validée
                </span>
              ) : ueOutOfReach ? (
                <span className="text-2xl font-bold text-[var(--tint-text)]">
                  &gt; 20 /20
                </span>
              ) : (
                <>
                  <span className="tabular-nums text-[1.75rem] font-bold text-[var(--text-primary)]">
                    {formatFrenchNumber(needUeClamped)}
                  </span>
                  <span className="text-sm text-[var(--text-secondary)]">
                    /20 minimum
                  </span>
                </>
              )}
            </div>
            <p className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)]">
              sur {targetLabel}
            </p>
          </div>

          <div className="border-t border-[var(--border-desktop)] pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.8125rem] text-[var(--text-secondary)]">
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
                <span className="tabular-nums min-w-[48px] text-center text-[0.9375rem] font-semibold text-[var(--text-primary)]">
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
        <h2 className="text-[1.0625rem] font-semibold text-[var(--text-primary)]">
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
              <span className="text-[2rem] font-bold text-[var(--status-success)]">
                Déjà acquis
              </span>
            ) : ueOutOfReach ? (
              <span className="text-[2rem] font-bold text-[var(--tint-text)]">
                Hors de portée
              </span>
            ) : (
              <>
                <span className="tabular-nums text-[2.5rem] font-bold leading-none tracking-[-0.01em] text-[var(--text-primary)]">
                  {formatFrenchNumber(needUeClamped)}
                </span>
                <span className="text-[1.0625rem] text-[var(--text-secondary)]">
                  /20
                </span>
              </>
            )}
          </div>
          <p className="mt-1 text-sm leading-[1.4] text-[var(--text-secondary)]">
            minimum sur {targetLabel} pour valider {target.ueCode} et ses{" "}
            {target.ue.ects} ECTS.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[0.9375rem] text-[var(--text-secondary)]">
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
              <span className="tabular-nums min-w-[54px] text-center text-[1.1875rem] font-semibold text-[var(--text-primary)]">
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
