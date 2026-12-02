import type {
  ClassNotation,
  Notation,
  UeConfig,
} from "@/types/isen";
import {
  getAllCursusEntries,
  type StructureSelection,
} from "@/data/structures_notes";

export type NoteSource = "api" | "retake" | "simulation" | "missing";

export interface ClassStats {
  min: number | null;
  avg: number | null;
  max: number | null;
}

export interface ComputedEvaluation {
  id: string;
  name: string;
  code: string;
  coeff: number;
  apiNote: number | null;
  simulatedNote: number | null;
  effectiveNote: number | null;
  source: NoteSource;
  date?: string;
  comments?: string;
  teachers?: string[];
  classStats?: ClassStats;
}

export interface ComputedMatiere {
  id: string;
  name: string;
  coeff: number;
  codeRattrapage?: string;
  moyenne: number | null;
  isComplete: boolean;
  isEliminatory: boolean;
  retakeApplied: boolean;
  evaluations: ComputedEvaluation[];
}

export interface ComputedUe {
  ue: string;
  ects: number;
  moyenne: number | null;
  rawMoyenne: number | null;
  isComplete: boolean;
  hasEliminatoryNote: boolean;
  isValidated: boolean;
  retakeApplied: boolean;
  hasSimulation: boolean;
  matieres: ComputedMatiere[];
}

export interface OutsideNote {
  code: string;
  name: string;
  note: number;
  date: string;
  comments: string;
  teachers: string[];
  classStats?: ClassStats;
}

export interface SemesterStats {
  moyenne: number | null;
  ects: number;
  totalEcts: number;
  complete: boolean;
}

export interface GradesComputationResult {
  ues: ComputedUe[];
  outsideStructure: OutsideNote[];
  stats: SemesterStats;
  delta?: number;
}

export interface ComputeGradesOptions {
  notations: Notation[];
  classNotations?: ClassNotation[];
  overrides?: Record<string, number | null>;
  showRattrapages?: boolean;
  semesterFilter?: string;
}

export function parseGradeValue(
  raw: string | number | undefined | null
): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 && raw <= 20 ? raw : null;
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(",", ".");
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 20 ? parsed : null;
}

export function stripYearPrefix(code: string): string {
  return code.trim().replace(/^\d{2}_/, "");
}

export function boundaryPrefixMatch(
  noteCode: string,
  configCode: string
): boolean {
  const normalizedNote = noteCode.trim();
  const normalizedConfig = configCode.trim();
  if (!normalizedNote || !normalizedConfig) return false;
  return (
    normalizedNote === normalizedConfig ||
    normalizedNote.startsWith(`${normalizedConfig}_`)
  );
}

function isRetakeCode(code: string): boolean {
  const upper = code.trim().toUpperCase();
  return upper.includes("_RATTRAPAGE_") || upper.endsWith("_RATTRAPAGE");
}

function parseFrenchDateDesc(dateStr: unknown): number {
  if (typeof dateStr !== "string") return 0;
  const match = dateStr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return 0;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  return new Date(year, month - 1, day).getTime();
}

function buildClassStatsMap(
  classNotations?: ClassNotation[]
): Map<string, ClassStats> {
  const map = new Map<string, ClassStats>();
  if (!classNotations) return map;

  for (const item of classNotations) {
    const code = typeof item.code === "string" ? item.code.trim() : "";
    if (!code) continue;

    let min = parseGradeValue(item.min ?? item.classMin);
    let avg = parseGradeValue(item.average ?? item.avg ?? item.classAverage);
    let max = parseGradeValue(item.max ?? item.classMax);

    if (
      min === null &&
      avg === null &&
      max === null &&
      typeof item.note === "string" &&
      item.note.includes("/")
    ) {
      const parts = item.note.split("/");
      if (parts.length >= 3) {
        min = parseGradeValue(parts[0]);
        avg = parseGradeValue(parts[1]);
        max = parseGradeValue(parts[2]);
      }
    }

    if (min !== null || avg !== null || max !== null) {
      const stats: ClassStats = { min, avg, max };
      map.set(code, stats);
      const stripped = stripYearPrefix(code);
      if (stripped && !map.has(stripped)) {
        map.set(stripped, stats);
      }
    }
  }

  return map;
}

function lookupClassStats(
  map: Map<string, ClassStats>,
  code: string
): ClassStats | undefined {
  const trimmed = code.trim();
  if (!trimmed) return undefined;
  return map.get(trimmed) ?? map.get(stripYearPrefix(trimmed));
}

interface IndexedNotation {
  idx: number;
  code: string;
  strippedCode: string;
  noteValue: number;
  notation: Notation;
}

function matchEvaluationNotation(
  evalCode: string,
  allConfigCodes: string[],
  normalNotes: IndexedNotation[],
  usedIndices: Set<number>
): IndexedNotation | null {
  const trimmedCode = evalCode.trim();
  if (!trimmedCode) return null;

  const available = normalNotes.filter((n) => !usedIndices.has(n.idx));

  // 1. Exact match
  const exact = available.find((n) => n.code === trimmedCode);
  if (exact) return exact;

  // 2. Exact match after stripping year prefix (e.g. 25_ vs 26_)
  const strippedEval = stripYearPrefix(trimmedCode);
  const strippedExact = available.find((n) => n.strippedCode === strippedEval);
  if (strippedExact) return strippedExact;

  // 3. Unique boundaryPrefix match (excluding longer config codes that also match, even across year prefixes)
  const allStrippedCodes = allConfigCodes.map(stripYearPrefix);
  const prefixCandidates = available.filter((n) => {
    if (!boundaryPrefixMatch(n.code, trimmedCode)) return false;
    return !allStrippedCodes.some(
      (other) =>
        other.length > strippedEval.length &&
        boundaryPrefixMatch(n.strippedCode, other)
    );
  });
  if (prefixCandidates.length === 1) return prefixCandidates[0];

  // 4. Unique boundaryPrefix match after stripping year prefix
  const strippedPrefixCandidates = available.filter((n) => {
    if (!boundaryPrefixMatch(n.strippedCode, strippedEval)) return false;
    return !allStrippedCodes.some(
      (other) =>
        other.length > strippedEval.length &&
        boundaryPrefixMatch(n.strippedCode, other)
    );
  });
  if (strippedPrefixCandidates.length === 1) return strippedPrefixCandidates[0];

  return null;
}

export function autoDetectCursus(
  notations: Notation[]
): StructureSelection | null {
  if (!notations || notations.length === 0) return null;

  const entries = getAllCursusEntries();
  let bestSelection: StructureSelection | null = null;
  let bestScore = 0;
  let bestSemesterNum = -1;

  for (const entry of entries) {
    if (entry.ues.length === 0) continue;

    const evalCodes: string[] = [];
    const retakeCodes: string[] = [];
    for (const ue of entry.ues) {
      for (const matiere of ue.matieres) {
        if (matiere.code_rattrapage?.trim()) {
          retakeCodes.push(matiere.code_rattrapage.trim());
        }
        for (const ev of matiere.evaluations) {
          if (ev.code?.trim()) {
            evalCodes.push(ev.code.trim());
          }
        }
      }
    }

    if (evalCodes.length === 0) continue;

    let score = 0;
    for (const notation of notations) {
      const noteCode = notation.code?.trim();
      if (!noteCode) continue;
      const strippedNote = stripYearPrefix(noteCode);

      const matchesEval = evalCodes.some(
        (cfg) =>
          noteCode === cfg ||
          strippedNote === stripYearPrefix(cfg) ||
          boundaryPrefixMatch(noteCode, cfg) ||
          boundaryPrefixMatch(strippedNote, stripYearPrefix(cfg))
      );

      const matchesRetake =
        !matchesEval &&
        retakeCodes.some(
          (rc) =>
            boundaryPrefixMatch(noteCode, rc) ||
            boundaryPrefixMatch(strippedNote, stripYearPrefix(rc))
        );

      if (matchesEval || matchesRetake) {
        score += 1;
      }
    }

    const semesterMatch = entry.semester.match(/\d+/);
    const semesterNum = semesterMatch ? Number(semesterMatch[0]) : 0;

    if (
      score > bestScore ||
      (score > 0 && score === bestScore && semesterNum > bestSemesterNum)
    ) {
      bestScore = score;
      bestSemesterNum = semesterNum;
      bestSelection = {
        year: entry.year,
        semester: entry.semester,
        major: entry.major,
      };
    }
  }

  return bestScore > 0 ? bestSelection : null;
}

function computeGradesInternal(
  structure: UeConfig[],
  options: ComputeGradesOptions,
  includeDelta: boolean
): GradesComputationResult {
  const showRattrapages = options.showRattrapages ?? true;
  const classStatsMap = buildClassStatsMap(options.classNotations);

  const normalNotes: IndexedNotation[] = [];
  const retakeNotes: IndexedNotation[] = [];

  options.notations.forEach((notation, idx) => {
    const noteValue = parseGradeValue(notation.note);
    if (noteValue === null) return;
    const code = typeof notation.code === "string" ? notation.code.trim() : "";
    const entry: IndexedNotation = {
      idx,
      code,
      strippedCode: stripYearPrefix(code),
      noteValue,
      notation,
    };
    if (isRetakeCode(code)) {
      retakeNotes.push(entry);
    } else {
      normalNotes.push(entry);
    }
  });

  const allConfigCodes: string[] = [];
  for (const ue of structure) {
    for (const matiere of ue.matieres) {
      for (const ev of matiere.evaluations) {
        const c = ev.code?.trim();
        if (c) allConfigCodes.push(c);
      }
    }
  }

  const usedIndices = new Set<number>();

  const computedUes: ComputedUe[] = structure.map((ueConfig, ui) => {
    const computedMatieres: ComputedMatiere[] = ueConfig.matieres.map(
      (matiereConfig, mi) => {
        const computedEvaluations: ComputedEvaluation[] =
          matiereConfig.evaluations.map((evalConfig, ei) => {
            const evalCode = evalConfig.code?.trim() ?? "";
            const evalId = `${ui}:${mi}:${ei}:${evalCode || evalConfig.name}`;

            const matched = matchEvaluationNotation(
              evalCode,
              allConfigCodes,
              normalNotes,
              usedIndices
            );

            let apiNote: number | null = null;
            let date: string | undefined;
            let comments: string | undefined;
            let teachers: string[] | undefined;

            if (matched) {
              usedIndices.add(matched.idx);
              apiNote = matched.noteValue;
              date = matched.notation.date;
              comments = matched.notation.comments;
              teachers = matched.notation.teachers;
            }

            const rawOverride = options.overrides?.[evalId];
            const validOverride =
              rawOverride !== undefined &&
              rawOverride !== null &&
              Number.isFinite(rawOverride) &&
              rawOverride >= 0 &&
              rawOverride <= 20
                ? rawOverride
                : null;

            const simulatedNote = validOverride;
            const effectiveNote =
              simulatedNote !== null ? simulatedNote : apiNote;
            const source: NoteSource =
              simulatedNote !== null
                ? "simulation"
                : apiNote !== null
                  ? "api"
                  : "missing";

            const classStats =
              lookupClassStats(classStatsMap, matched?.code ?? evalCode) ??
              undefined;

            return {
              id: evalId,
              name: evalConfig.name,
              code: evalCode,
              coeff: evalConfig.coeff,
              apiNote,
              simulatedNote,
              effectiveNote,
              source,
              date,
              comments,
              teachers,
              classStats,
            };
          });

        let retakeApplied = false;
        const retakeCode = matiereConfig.code_rattrapage?.trim();
        if (showRattrapages && retakeCode) {
          const strippedRetake = stripYearPrefix(retakeCode);
          const matchingRetakes = retakeNotes.filter(
            (r) =>
              boundaryPrefixMatch(r.code, retakeCode) ||
              boundaryPrefixMatch(r.strippedCode, strippedRetake) ||
              r.code.includes(`_${retakeCode}_`) ||
              r.strippedCode.includes(`_${strippedRetake}_`)
          );

          if (matchingRetakes.length > 0) {
            for (const r of matchingRetakes) {
              usedIndices.add(r.idx);
            }
            const bestRetake = matchingRetakes.reduce((best, curr) =>
              curr.noteValue > best.noteValue ? curr : best
            );

            for (const ev of computedEvaluations) {
              if ((ev.effectiveNote ?? -1) < bestRetake.noteValue) {
                ev.effectiveNote = bestRetake.noteValue;
                ev.source = "retake";
                retakeApplied = true;
              }
            }
          }
        }

        let weightedSum = 0;
        let weightSum = 0;
        for (const ev of computedEvaluations) {
          if (ev.effectiveNote !== null && ev.coeff > 0) {
            weightedSum += ev.effectiveNote * ev.coeff;
            weightSum += ev.coeff;
          }
        }

        const moyenne = weightSum > 0 ? weightedSum / weightSum : null;
        const isComplete =
          computedEvaluations.length > 0 &&
          computedEvaluations.every((ev) => ev.effectiveNote !== null);
        const isEliminatory = moyenne !== null && moyenne < 6;

        return {
          id: `${ui}:${mi}:${matiereConfig.name}`,
          name: matiereConfig.name,
          coeff: matiereConfig.coeff_matiere,
          codeRattrapage: retakeCode || undefined,
          moyenne,
          isComplete,
          isEliminatory,
          retakeApplied,
          evaluations: computedEvaluations,
        };
      }
    );

    let ueWeightedSum = 0;
    let ueWeightSum = 0;
    for (const m of computedMatieres) {
      if (m.moyenne !== null && m.coeff > 0) {
        ueWeightedSum += m.moyenne * m.coeff;
        ueWeightSum += m.coeff;
      }
    }

    const rawMoyenne = ueWeightSum > 0 ? ueWeightedSum / ueWeightSum : null;
    const retakeApplied = computedMatieres.some((m) => m.retakeApplied);
    const moyenne =
      rawMoyenne !== null
        ? retakeApplied
          ? Math.min(10, rawMoyenne)
          : rawMoyenne
        : null;

    const isComplete =
      computedMatieres.length > 0 &&
      computedMatieres.every((m) => m.isComplete);
    const hasEliminatoryNote = computedMatieres.some((m) => m.isEliminatory);
    const isValidated =
      isComplete && moyenne !== null && moyenne >= 10 && !hasEliminatoryNote;
    const hasSimulation = computedMatieres.some((m) =>
      m.evaluations.some((ev) => ev.source === "simulation")
    );

    return {
      ue: ueConfig.ue,
      ects: ueConfig.ects,
      moyenne,
      rawMoyenne,
      isComplete,
      hasEliminatoryNote,
      isValidated,
      retakeApplied,
      hasSimulation,
      matieres: computedMatieres,
    };
  });

  const academicUes = computedUes.filter((u) => u.ects > 0);
  let semWeightedSum = 0;
  let semWeightSum = 0;
  let validatedEcts = 0;
  let totalEcts = 0;

  for (const ue of academicUes) {
    totalEcts += ue.ects;
    if (ue.isValidated) {
      validatedEcts += ue.ects;
    }
    if (ue.moyenne !== null) {
      semWeightedSum += ue.moyenne * ue.ects;
      semWeightSum += ue.ects;
    }
  }

  const stats: SemesterStats = {
    moyenne: semWeightSum > 0 ? semWeightedSum / semWeightSum : null,
    ects: validatedEcts,
    totalEcts,
    complete:
      academicUes.length > 0 && academicUes.every((ue) => ue.isComplete),
  };

  const semesterToken = options.semesterFilter
    ? `_S${options.semesterFilter.replace(/^S/i, "")}_`.toUpperCase()
    : null;

  const outsideStructure: OutsideNote[] = [...normalNotes, ...retakeNotes]
    .filter((n) => !usedIndices.has(n.idx))
    .filter((n) =>
      semesterToken ? n.code.toUpperCase().includes(semesterToken) : true
    )
    .sort(
      (a, b) =>
        parseFrenchDateDesc(b.notation.date) -
        parseFrenchDateDesc(a.notation.date)
    )
    .map((n) => ({
      code: n.code,
      name: typeof n.notation.name === "string" ? n.notation.name : "",
      note: n.noteValue,
      date: typeof n.notation.date === "string" ? n.notation.date : "",
      comments:
        typeof n.notation.comments === "string" ? n.notation.comments : "",
      teachers: Array.isArray(n.notation.teachers)
        ? n.notation.teachers.filter((t): t is string => typeof t === "string")
        : [],
      classStats: lookupClassStats(classStatsMap, n.code),
    }));

  let delta: number | undefined;
  if (
    includeDelta &&
    options.overrides &&
    Object.keys(options.overrides).length > 0
  ) {
    const baseline = computeGradesInternal(
      structure,
      { ...options, overrides: undefined },
      false
    );
    if (stats.moyenne !== null && baseline.stats.moyenne !== null) {
      delta = stats.moyenne - baseline.stats.moyenne;
    }
  }

  return {
    ues: computedUes,
    outsideStructure,
    stats,
    ...(delta !== undefined ? { delta } : {}),
  };
}

export function computeGrades(
  structure: UeConfig[],
  options: ComputeGradesOptions
): GradesComputationResult {
  return computeGradesInternal(structure, options, true);
}
