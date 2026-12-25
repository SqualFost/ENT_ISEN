"use client";

import React from "react";
import Link from "next/link";
import {
  BookMarked,
  ChevronLeft,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import {
  EctsSegmentedBar,
  SplitDecimal,
  formatFrenchNumber,
} from "@/components/ui/AcademicWidgets";
import type { StructureSelection } from "@/data/structures_notes";
import type { ComputedUe, SemesterStats } from "@/lib/grades-engine";
import { TargetCalculatorCard } from "./TargetCalculatorCard";
import type { SimDiffRow } from "./notes-helpers";

export function SimulatorHeader({
  isDesktop,
  semester,
  simStats,
  realMoyenne,
  simDelta,
  ectsDiff,
  simDiffCount,
  hasSimChanges,
  onExit,
  onReset,
}: {
  isDesktop: boolean;
  semester: string;
  simStats: SemesterStats;
  realMoyenne: number | null;
  simDelta: number | undefined;
  ectsDiff: number;
  simDiffCount: number;
  hasSimChanges: boolean;
  onExit: () => void;
  onReset: () => void;
}) {
  if (!isDesktop) {
    return (
      <div className="space-y-3">
        <div className="grid min-h-11 grid-cols-3 items-center">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-0.5 justify-self-start text-base text-[var(--tint-text)] cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Notes</span>
          </button>
          <h1 className="justify-self-center text-[1.0625rem] font-semibold text-[var(--text-primary)]">
            Simulation
          </h1>
          <button
            type="button"
            onClick={onReset}
            className="justify-self-end text-[0.9375rem] text-[var(--tint-text)] cursor-pointer"
          >
            Réinitialiser
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[14px] bg-[var(--bg-surface)] px-3.5 py-3">
            <div className="text-[0.8125rem] text-[var(--text-secondary)]">
              Moyenne simulée
            </div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="tabular-nums text-[1.75rem] font-bold leading-none text-[var(--text-primary)]">
                {simStats.moyenne !== null
                  ? formatFrenchNumber(simStats.moyenne)
                  : "—"}
              </span>
              <span className="text-sm text-[var(--text-secondary)]">
                /20
              </span>
            </div>
            <div className="mt-1 text-xs tabular-nums">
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
                <span className="text-[var(--text-secondary)]">identique</span>
              )}
              {realMoyenne !== null && (
                <span className="text-[var(--text-secondary)]">
                  , réelle {formatFrenchNumber(realMoyenne)}
                </span>
              )}
            </div>
          </div>

          <div className="rounded-[14px] bg-[var(--bg-surface)] px-3.5 py-3">
            <div className="text-[0.8125rem] text-[var(--text-secondary)]">
              Crédits ECTS
            </div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="tabular-nums text-[1.75rem] font-bold leading-none text-[var(--text-primary)]">
                {simStats.ects}
              </span>
              <span className="text-sm text-[var(--text-secondary)]">
                /{simStats.totalEcts}
              </span>
            </div>
            <div
              className={`mt-1 text-xs font-semibold ${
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
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <button
          type="button"
          onClick={onExit}
          className="mb-2 inline-flex items-center gap-1 text-[0.8125rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Notes</span>
        </button>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[1.75rem] font-bold tracking-[-0.01em] text-[var(--text-primary)]">
              Simulation du {semester}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Modifie tes notes ou ajoute-en : rien n&apos;est envoyé à
              WebAurion.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 py-1 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Réinitialiser</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex min-h-[34px] items-center rounded-[8px] bg-[#E70021] px-3.5 py-1 text-sm font-medium text-white hover:bg-[var(--tint-hover)] cursor-pointer"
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
          <div className="text-[0.8125rem] text-[var(--text-secondary)]">
            Moyenne simulée
          </div>
          <div className="mt-1.5 tabular-nums text-[1.75rem] font-semibold text-[var(--text-primary)]">
            {simStats.moyenne !== null
              ? formatFrenchNumber(simStats.moyenne)
              : "—"}{" "}
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              /20
            </span>
          </div>
          <div className="mt-1 text-[0.8125rem] tabular-nums">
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
              <span className="text-[var(--text-secondary)]">identique</span>
            )}
            {realMoyenne !== null && (
              <span className="text-[var(--text-secondary)]">
                {" "}
                vs réelle {formatFrenchNumber(realMoyenne)}
              </span>
            )}
          </div>
        </div>

        <div className="border-l border-[var(--border-desktop)] px-5 py-4">
          <div className="text-[0.8125rem] text-[var(--text-secondary)]">
            Crédits ECTS
          </div>
          <div className="mt-1.5 tabular-nums text-[1.75rem] font-semibold text-[var(--text-primary)]">
            {simStats.ects}{" "}
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              / {simStats.totalEcts}
            </span>
          </div>
          <div
            className={`mt-1 text-[0.8125rem] font-medium ${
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
          <div className="text-[0.8125rem] text-[var(--text-secondary)]">
            Modifications
          </div>
          <div className="mt-1.5 tabular-nums text-[1.75rem] font-semibold text-[var(--text-primary)]">
            {simDiffCount}
          </div>
          <div className="mt-1 text-[0.8125rem] text-[var(--text-secondary)]">
            {hasSimChanges
              ? "note(s) modifiée(s) ou ajoutée(s)"
              : "par rapport au relevé réel"}
          </div>
        </div>
      </section>
    </div>
  );
}

export function NotesSummaryHeader({
  isDesktop,
  activeSelection,
  semesters,
  ues,
  stats,
  validatedUeCount,
  creditUeCount,
  activeTab,
  isSimulatorMode,
  showRattrapages,
  onSemesterChange,
  onToggleRattrapages,
  onEnterSimulator,
}: {
  isDesktop: boolean;
  activeSelection: StructureSelection;
  semesters: string[];
  ues: ComputedUe[];
  stats: SemesterStats;
  validatedUeCount: number;
  creditUeCount: number;
  activeTab: "maquette" | "all";
  isSimulatorMode: boolean;
  showRattrapages: boolean;
  onSemesterChange: (semester: string) => void;
  onToggleRattrapages: () => void;
  onEnterSimulator: () => void;
}) {
  if (!isDesktop) {
    return (
      <div className="space-y-4">
        <div className="flex items-end justify-between gap-3 px-1">
          <h1 className="text-[2.125rem] font-bold leading-[1.15] tracking-[0.01em] text-[var(--text-primary)]">
            Notes
          </h1>
          <select
            id="select-semester-mobile"
            aria-label="Semestre"
            value={activeSelection.semester}
            onChange={(e) => onSemesterChange(e.target.value)}
            className="min-h-8 rounded-full bg-[var(--bg-fill)] px-3 py-1 text-sm font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer"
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
            <div className="flex items-center justify-between text-sm text-[var(--text-secondary)]">
              <span>Moyenne générale</span>
              <Link
                href="/profil"
                className="text-[0.8125rem] font-medium text-[var(--tint-text)]"
              >
                {activeSelection.year} · {activeSelection.major}
              </Link>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              {stats.moyenne !== null ? (
                <SplitDecimal
                  value={stats.moyenne}
                  intClassName="text-[2.5rem] font-bold leading-none tracking-[-0.01em] text-[var(--text-primary)]"
                  decClassName="text-[1.75rem]"
                />
              ) : (
                <span className="text-[2.5rem] font-bold leading-none text-[var(--text-tertiary)]">
                  —
                </span>
              )}
              <span className="text-[1.0625rem] text-[var(--text-secondary)]">
                /20
              </span>
            </div>
          </div>
          <div className="ml-4 h-px bg-[var(--border-subtle)]" />
          <div className="px-4 py-3.5">
            <EctsSegmentedBar
              ues={ues}
              ects={stats.ects}
              totalEcts={stats.totalEcts}
            />
          </div>
        </section>

        {/* Mobile Simulator CTA Button + Rattrapage Switch */}
        <div className="flex gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={isSimulatorMode}
            onClick={onEnterSimulator}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-[var(--bg-surface)] py-2 text-base font-semibold text-[var(--tint-text)] cursor-pointer"
          >
            <SlidersHorizontal className="h-[18px] w-[18px]" />
            <span>Simulateur</span>
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={showRattrapages}
            onClick={onToggleRattrapages}
            className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-[12px] px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              showRattrapages
                ? "bg-[var(--status-warning-fill)] text-white"
                : "bg-[var(--bg-surface)] text-[var(--text-primary)]"
            }`}
          >
            <RefreshCw className="h-4 w-4" />
            <span>Rattrapages</span>
          </button>
        </div>

        <Link
          href="/annales"
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[var(--bg-surface)] py-2 text-sm font-semibold text-[var(--text-primary)]"
        >
          <BookMarked className="h-4 w-4 text-[var(--tint-text)]" />
          <span>Consulter les annales de partiels</span>
        </Link>

        {activeTab === "maquette" && (
          <TargetCalculatorCard ues={ues} variant="mobile" />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.75rem] font-bold tracking-[-0.01em] text-[var(--text-primary)]">
            Notes
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {activeSelection.year}, {activeSelection.major} ·{" "}
            <Link
              href="/profil"
              className="font-medium text-[var(--tint-text)] hover:underline"
            >
              Modifier le cursus
            </Link>{" "}
            ·{" "}
            <Link
              href="/annales"
              className="font-medium text-[var(--text-primary)] hover:underline"
            >
              Annales de partiels
            </Link>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            id="select-semester"
            aria-label="Semestre"
            value={activeSelection.semester}
            onChange={(e) => onSemesterChange(e.target.value)}
            className="min-h-[34px] rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 py-1 text-sm font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none cursor-pointer"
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
            onClick={onToggleRattrapages}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border px-3 py-1 text-sm font-medium transition-colors cursor-pointer ${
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
            onClick={onEnterSimulator}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] bg-[#E70021] px-3.5 py-1 text-sm font-medium text-white transition-colors hover:bg-[var(--tint-hover)] cursor-pointer"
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
          <div className="text-sm text-[var(--text-secondary)]">
            Moyenne générale du {activeSelection.semester}
          </div>
          <div className="mt-1 tabular-nums text-[2.5rem] font-bold leading-[1.1] tracking-[-0.02em] text-[var(--text-primary)]">
            {stats.moyenne !== null ? formatFrenchNumber(stats.moyenne) : "—"}
            <span className="text-base font-medium text-[var(--text-secondary)]">
              {" "}
              /20
            </span>
          </div>
        </div>

        <div className="max-w-[440px] flex-1 basis-[280px]">
          <EctsSegmentedBar
            ues={ues}
            ects={stats.ects}
            totalEcts={stats.totalEcts}
          />
          <p className="mt-2 text-[0.8125rem] text-[var(--text-secondary)]">
            {validatedUeCount} UE validée
            {validatedUeCount > 1 ? "s" : ""} sur {creditUeCount}.
          </p>
        </div>
      </section>
    </div>
  );
}

export function SimulatorDiffSidebar({
  simDiffList,
}: {
  simDiffList: SimDiffRow[];
}) {
  return (
    <section className="overflow-hidden rounded-[12px] border border-[var(--border-desktop)] bg-[var(--bg-surface)]">
      <div className="border-b border-[var(--border-desktop)] px-4 py-3.5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Ce qui change
        </h2>
      </div>
      {simDiffList.length === 0 ? (
        <p className="p-4 text-sm text-[var(--text-secondary)]">
          Modifie une note ou ajoute-en une pour voir l&apos;impact ici.
        </p>
      ) : (
        <div className="divide-y divide-[var(--border-row)]">
          {simDiffList.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between gap-3 px-4 py-2.5 text-[0.8125rem]"
            >
              <span className="truncate text-[var(--text-primary)]">
                {d.name}
              </span>
              <span className="tabular-nums shrink-0 whitespace-nowrap">
                <span className="text-[var(--text-secondary)]">{d.from}</span>{" "}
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
  );
}
