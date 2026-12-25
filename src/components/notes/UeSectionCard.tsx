"use client";

import React, { useEffect, useMemo, useRef } from "react";
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  X,
} from "lucide-react";
import {
  ClassRangeBar,
  formatFrenchNumber,
  getUePalette,
} from "@/components/ui/AcademicWidgets";
import type { ComputedEvaluation, ComputedUe } from "@/lib/grades-engine";
import {
  getUeDisplayName,
  getUeShortCode,
  type ExtraSimNote,
} from "./notes-helpers";

export function UeSectionCard({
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
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const handleBeforeMatch = () => {
      if (!isExpanded) {
        onToggle();
      }
    };
    el.addEventListener("beforematch", handleBeforeMatch);
    return () => {
      el.removeEventListener("beforematch", handleBeforeMatch);
    };
  }, [isExpanded, onToggle]);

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
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-elevated)]/60 md:bg-[var(--bg-elevated)] md:py-3 cursor-pointer"
      >
        <span
          className={`inline-flex min-h-8 min-w-[44px] shrink-0 items-center justify-center rounded-[8px] px-2 text-[0.75rem] font-bold tracking-[0.02em] ${palette.bg} ${palette.text}`}
        >
          {ueCode}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-[1rem] font-semibold text-[var(--text-primary)] md:text-[0.9375rem]">
              {ueTitle}
            </h3>
            {ue.hasEliminatoryNote && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-danger-soft)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--tint-text)]">
                <AlertTriangle className="h-3 w-3" />
                <span>Note &lt; 6</span>
              </span>
            )}
          </div>
          <div className={`mt-0.5 text-[0.8125rem] md:hidden ${statusMeta.textCls}`}>
            {statusMeta.sub}
          </div>
          <div className="mt-0.5 hidden text-[0.8125rem] text-[var(--text-secondary)] md:block">
            {ue.ects} ECTS · {ue.matieres.filter((m) => !m.name.startsWith("__extra_")).length} module
            {ue.matieres.filter((m) => !m.name.startsWith("__extra_")).length > 1 ? "s" : ""}
          </div>
        </div>

        <span
          className={`hidden rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold md:inline-flex ${statusMeta.pillCls}`}
        >
          {statusMeta.label}
        </span>

        <div className="flex shrink-0 items-center gap-2.5 text-right">
          <div>
            <span className="tabular-nums text-[1.25rem] font-bold text-[var(--text-primary)] md:text-[1.125rem]">
              {ue.moyenne !== null ? formatFrenchNumber(ue.moyenne) : "—"}
            </span>
            {ue.moyenne !== null && (
              <span className="text-[0.75rem] text-[var(--text-secondary)]">
                /20
              </span>
            )}
          </div>
          {isExpanded ? (
            <ChevronUp className="h-4 w-4 text-[var(--text-tertiary)]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--text-tertiary)]" />
          )}
        </div>
      </button>

      {/* Expanded Body (kept searchable via hidden="until-found") */}
      <div
        ref={bodyRef}
        hidden={isExpanded ? undefined : ("until-found" as unknown as boolean)}
        className="border-t border-[var(--border-subtle)] md:border-[var(--border-desktop)]"
      >
        {/* Desktop Table View (Normal Mode) */}
        {isDesktop && !isSimulatorMode && (
          <div
            tabIndex={0}
            role="region"
            aria-label={ue.ue}
            className="overflow-x-auto"
          >
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{ue.ue}</caption>
              <thead>
                <tr className="border-b border-[var(--border-desktop)] text-[0.8125rem] text-[var(--text-secondary)]">
                  <th scope="col" className="px-4 py-2 font-medium">Module / Épreuve</th>
                  <th scope="col" className="px-3 py-2 font-medium">Coef</th>
                  <th scope="col" className="px-3 py-2 font-medium">Date</th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Position dans la promo
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Moy. promo
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Note</th>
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
                          className="border-b border-[var(--border-row)] text-[0.875rem] last:border-b-0 hover:bg-[var(--bg-elevated)]/50"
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
                                    <span className="rounded bg-[var(--status-warning-soft)] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[var(--status-warning)]">
                                      Rattrapage
                                    </span>
                                  )}
                                  {row.matiereElim && (
                                    <span className="rounded bg-[var(--status-danger-soft)] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[var(--tint-text)]">
                                      &lt; 6
                                    </span>
                                  )}
                                </div>
                                {showMatiereSub && (
                                  <div className="text-[0.75rem] text-[var(--text-secondary)]">
                                    {row.matiereName}
                                  </div>
                                )}
                                {ev.comments && (
                                  <div className="text-[0.75rem] italic text-[var(--text-secondary)]">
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
                              <span className="text-[0.8125rem] text-[var(--status-warning)]">
                                À venir
                              </span>
                            ) : (
                              <span className="text-[0.8125rem] text-[var(--text-tertiary)]">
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
              <div
                tabIndex={0}
                role="region"
                aria-label={`Simulateur — ${ue.ue}`}
                className="overflow-x-auto"
              >
                <table className="w-full border-collapse text-left">
                  <caption className="sr-only">Simulateur — {ue.ue}</caption>
                  <thead>
                    <tr className="border-b border-[var(--border-desktop)] text-[0.8125rem] text-[var(--text-secondary)]">
                      <th scope="col" className="px-4 py-2 font-medium">
                        Module / Épreuve
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Coefficient
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Réelle
                      </th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">
                        Simulée
                      </th>
                    </tr>
                  </thead>
                  <tbody>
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
                          (ev.apiNote === null ||
                            Math.abs(ovVal - ev.apiNote) > 0.001);

                        return (
                          <tr
                            key={ev.id}
                            className="border-b border-[var(--border-row)] text-[0.875rem]"
                          >
                            <td className="px-4 py-2.5">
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
                                  {matiereName.toLowerCase() !==
                                    ev.name.toLowerCase() && (
                                    <div className="truncate text-[0.75rem] text-[var(--text-secondary)]">
                                      {matiereName}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-[var(--text-secondary)]">
                              coef {ev.coeff}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-right text-[var(--text-secondary)]">
                              {ev.apiNote !== null
                                ? formatFrenchNumber(ev.apiNote)
                                : "à venir"}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex justify-end">
                                <label
                                  htmlFor={`sim-d-${ev.id}`}
                                  className="sr-only"
                                >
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
                                  className={`tabular-nums min-h-[34px] w-[96px] rounded-[9px] border-[1.5px] bg-[var(--bg-fill)] px-2.5 text-right text-[0.875rem] font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none ${
                                    isModified
                                      ? "border-[#E70021]"
                                      : "border-transparent"
                                  }`}
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                    {/* Extra Added Simulated Notes (Desktop) */}
                    {extraNotes.map((ex) => (
                      <tr
                        key={ex.id}
                        className="border-b border-[var(--border-row)] bg-[#FFFBFB] text-[0.875rem] dark:bg-[#3D0F16]/30"
                      >
                        <td className="px-4 py-2.5">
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
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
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
                            <span className="tabular-nums min-w-[44px] text-center text-[0.8125rem]">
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
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right text-[var(--text-secondary)]">
                          nouvelle
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex justify-end">
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="Note ajoutée simulée"
                              placeholder="—"
                              value={ex.rawValue}
                              onChange={(e) =>
                                onUpdateExtra(ex.id, {
                                  rawValue: e.target.value,
                                })
                              }
                              className="tabular-nums min-h-[34px] w-[96px] rounded-[9px] border-[1.5px] border-[#E70021] bg-[var(--bg-fill)] px-2.5 text-right text-[0.875rem] font-semibold text-[var(--text-primary)] focus:outline-none"
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={() => onAddExtra(ue.ue)}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[0.875rem] font-medium text-[var(--tint-text)] transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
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
                          <div className="text-[1rem] font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                            {ev.name}
                          </div>
                          <div className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)]">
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
                              className={`tabular-nums min-h-[38px] w-[78px] rounded-[9px] border-[1.5px] bg-[var(--bg-fill)] px-2.5 text-right text-[1rem] font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none ${
                                isModified
                                  ? "border-[#E70021]"
                                  : "border-transparent"
                              }`}
                            />
                            <span
                              className={`text-[0.6875rem] ${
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
                                className={`tabular-nums text-[1.1875rem] font-semibold ${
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
                              <span className="text-[1.1875rem] font-semibold text-[var(--text-tertiary)]">
                                —
                              </span>
                            )}
                            {ev.classStats?.avg !== null &&
                            ev.classStats?.avg !== undefined ? (
                              <span className="tabular-nums text-[0.75rem] text-[var(--text-secondary)]">
                                moy. promo {formatFrenchNumber(ev.classStats.avg)}
                              </span>
                            ) : ev.source === "missing" ? (
                              <span className="text-[0.75rem] text-[var(--status-warning)]">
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
                      <div className="text-[1rem] text-[var(--tint-text)]">
                        {ex.label}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[0.8125rem] text-[var(--text-secondary)]">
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
                      className="tabular-nums min-h-[38px] w-[78px] shrink-0 rounded-[9px] border-[1.5px] border-[#E70021] bg-[var(--bg-fill)] px-2.5 text-right text-[1rem] font-semibold text-[var(--text-primary)] focus:outline-none"
                    />
                  </div>
                ))}

              {isSimulatorMode && (
                <button
                  type="button"
                  onClick={() => onAddExtra(ue.ue)}
                  className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-[1rem] text-[var(--tint-text)] cursor-pointer"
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
    </section>
  );
}
