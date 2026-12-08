"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { formatFrenchNumber } from "@/components/ui/AcademicWidgets";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TargetCalculatorCard } from "@/components/notes/TargetCalculatorCard";
import { UeSectionCard } from "@/components/notes/UeSectionCard";
import {
  AllGradesTab,
  OutsideStructureCard,
} from "@/components/notes/AllGradesSection";
import {
  NotesSummaryHeader,
  SimulatorDiffSidebar,
  SimulatorHeader,
} from "@/components/notes/NotesHeaders";
import {
  getUeShortCode,
  parseDecimalInput,
  parseFrenchDateMs,
  type ExtraSimNote,
  type SimDiffRow,
} from "@/components/notes/notes-helpers";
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
} from "@/lib/grades-engine";
import {
  resolveActiveCursus,
  saveCursus,
  useSavedCursus,
} from "@/lib/cursus-storage";
import type { ClassNotation, Notation, UeConfig } from "@/types/isen";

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

  const simDiffList = useMemo<SimDiffRow[]>(() => {
    if (!isSimulatorMode) return [];
    const items: SimDiffRow[] = [];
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

        {/* Header & Summary */}
        {isSimulatorMode ? (
          <SimulatorHeader
            isDesktop={isDesktop}
            semester={activeSelection.semester}
            simStats={result.stats}
            realMoyenne={realResult.stats.moyenne}
            simDelta={simDelta}
            ectsDiff={ectsDiff}
            simDiffCount={simDiffList.length}
            hasSimChanges={hasSimChanges}
            onExit={() => setIsSimulatorMode(false)}
            onReset={handleResetSimulator}
          />
        ) : (
          <NotesSummaryHeader
            isDesktop={isDesktop}
            activeSelection={activeSelection}
            semesters={semesters}
            ues={result.ues}
            stats={result.stats}
            validatedUeCount={validatedUeCount}
            creditUeCount={creditUeCount}
            activeTab={activeTab}
            isSimulatorMode={isSimulatorMode}
            showRattrapages={showRattrapages}
            onSemesterChange={handleSemesterChange}
            onToggleRattrapages={() => setShowRattrapages((p) => !p)}
            onEnterSimulator={() => {
              setActiveTab("maquette");
              setIsSimulatorMode(true);
            }}
          />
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

        {/* Main Content */}
        {isFetching && !isDemo && notations.length === 0 ? (
          <div className="space-y-3">
            <div className="h-28 animate-pulse rounded-[14px] bg-[var(--bg-surface)]" />
            <div className="h-28 animate-pulse rounded-[14px] bg-[var(--bg-surface)]" />
          </div>
        ) : activeTab === "maquette" || isSimulatorMode ? (
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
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

              {!isSimulatorMode && (
                <OutsideStructureCard items={result.outsideStructure} />
              )}

              <p className="px-2 text-[13px] leading-[1.4] text-[var(--text-secondary)] md:px-0">
                Moyenne d&apos;UE pondérée par les coefficients, moyenne
                générale pondérée par les ECTS.
              </p>
            </div>

            <aside className="hidden w-full shrink-0 flex-col gap-4 lg:flex lg:w-[290px]">
              {isSimulatorMode ? (
                <SimulatorDiffSidebar simDiffList={simDiffList} />
              ) : (
                <TargetCalculatorCard ues={result.ues} variant="desktop" />
              )}
            </aside>
          </div>
        ) : (
          <AllGradesTab
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notations={sortedFilteredNotations}
            classAvgMap={classAvgMap}
          />
        )}
      </div>
    </AppShell>
  );
}
