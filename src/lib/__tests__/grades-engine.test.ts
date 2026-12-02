import { describe, expect, it } from "vitest";
import {
  ALL_STRUCTURES,
  getAllCursusEntries,
  getMajors,
  getSemesters,
  getStructure,
  getYears,
  resolveStructureKey,
} from "@/data/structures_notes";
import { DEMO_CLASS_NOTATIONS, DEMO_NOTATIONS } from "@/lib/demo-data";
import {
  autoDetectCursus,
  boundaryPrefixMatch,
  computeGrades,
  parseGradeValue,
  stripYearPrefix,
} from "@/lib/grades-engine";
import type { ClassNotation, Notation, UeConfig } from "@/types/isen";

describe("structures_notes catalog", () => {
  it("loads all 23 semester JSON structures and skips empty N2 in getYears()", () => {
    expect(Object.keys(ALL_STRUCTURES)).toHaveLength(23);
    expect(getYears()).toEqual(["N1", "N3", "ISEN4", "ISENA4"]);
    expect(getSemesters("N2")).toEqual([]);
    expect(getSemesters("ISEN4")).toEqual(["S7", "S8"]);
    expect(getMajors("ISEN4", "S7")).toContain("DEV_LOGICIEL");
    expect(resolveStructureKey("ISEN4", "S7", "DEV_LOGICIEL")).toBe(
      "annee_4/S7_DEV_LOGICIEL"
    );
    expect(getAllCursusEntries()).toHaveLength(23);
  });

  it("handles S1_CIN (30 academic ECTS + 0-ECTS UE), empty S2_CIN, and S7_DEV_LOGICIEL", () => {
    const s1 = getStructure("N1", "S1", "CIN");
    expect(s1.length).toBe(8);
    expect(s1.some((u) => u.ects === 0)).toBe(true);
    const s1AcademicEcts = s1
      .filter((u) => u.ects > 0)
      .reduce((sum, u) => sum + u.ects, 0);
    expect(s1AcademicEcts).toBe(30);

    const s2 = getStructure("N1", "S2", "CIN");
    expect(s2).toEqual([]);

    const s7 = getStructure("ISEN4", "S7", "DEV_LOGICIEL");
    expect(s7).toHaveLength(7);
    expect(s7.reduce((sum, u) => sum + u.ects, 0)).toBe(30);
  });
});

describe("grades-engine helpers", () => {
  it("parseGradeValue parses valid numbers and French/English decimals, rejects invalid", () => {
    expect(parseGradeValue("15.5")).toBe(15.5);
    expect(parseGradeValue("15,5")).toBe(15.5);
    expect(parseGradeValue(" 12 ")).toBe(12);
    expect(parseGradeValue(0)).toBe(0);
    expect(parseGradeValue(20)).toBe(20);
    expect(parseGradeValue("")).toBeNull();
    expect(parseGradeValue("   ")).toBeNull();
    expect(parseGradeValue("ABS")).toBeNull();
    expect(parseGradeValue("-1")).toBeNull();
    expect(parseGradeValue("20.5")).toBeNull();
    expect(parseGradeValue(Number.NaN)).toBeNull();
    expect(parseGradeValue(null)).toBeNull();
    expect(parseGradeValue(undefined)).toBeNull();
  });

  it("stripYearPrefix removes leading two-digit year prefix", () => {
    expect(stripYearPrefix("26_ISEN_MED_ISEN4_S7_LINUX_EXAMEN")).toBe(
      "ISEN_MED_ISEN4_S7_LINUX_EXAMEN"
    );
    expect(stripYearPrefix("25_ISEN_MED_ISEN4_S7_LINUX_EXAMEN")).toBe(
      "ISEN_MED_ISEN4_S7_LINUX_EXAMEN"
    );
    expect(stripYearPrefix("NO_PREFIX")).toBe("NO_PREFIX");
  });

  it("boundaryPrefixMatch matches exact or underscore-bounded prefixes only", () => {
    expect(boundaryPrefixMatch("CODE_A", "CODE_A")).toBe(true);
    expect(boundaryPrefixMatch("CODE_A_1", "CODE_A")).toBe(true);
    expect(boundaryPrefixMatch("CODE_AB", "CODE_A")).toBe(false);
    expect(boundaryPrefixMatch("", "CODE_A")).toBe(false);
  });
});

describe("autoDetectCursus", () => {
  it("detects ISEN4 S7 DEV_LOGICIEL from DEMO_NOTATIONS", () => {
    expect(autoDetectCursus(DEMO_NOTATIONS)).toEqual({
      year: "ISEN4",
      semester: "S7",
      major: "DEV_LOGICIEL",
    });
  });

  it("returns null for empty or unknown notations", () => {
    expect(autoDetectCursus([])).toBeNull();
    expect(
      autoDetectCursus([
        {
          date: "01/12/2025",
          code: "UNKNOWN_CODE_XYZ",
          name: "Unknown",
          note: "12",
          absenceReason: "",
          comments: "",
          teachers: [],
        },
      ])
    ).toBeNull();
  });
});

describe("computeGrades", () => {
  it("computes DEMO_NOTATIONS against S7_DEV_LOGICIEL with rattrapage cap, class stats, and outsideStructure", () => {
    const s7 = getStructure("ISEN4", "S7", "DEV_LOGICIEL");
    const result = computeGrades(s7, {
      notations: DEMO_NOTATIONS,
      classNotations: DEMO_CLASS_NOTATIONS,
      semesterFilter: "S7",
    });

    expect(result.ues).toHaveLength(7);
    expect(result.stats.totalEcts).toBe(30);
    expect(result.stats.moyenne).not.toBeNull();

    // UE1 IA has PF_DEV_EXAMEN = 7.5 and PF_DEV_RATTRAPAGE = 13.5 -> retakeApplied & capped at 10
    const ue1 = result.ues[0];
    expect(ue1.retakeApplied).toBe(true);
    expect(ue1.rawMoyenne).toBeGreaterThan(10);
    expect(ue1.moyenne).toBe(10);
    expect(ue1.isValidated).toBe(true);

    // Class stats merged onto evaluations
    const genAiEval = ue1.matieres[0].evaluations[0];
    expect(genAiEval.classStats).toEqual({
      min: 8.5,
      avg: 13.4,
      max: 18.5,
    });

    // TOEIC_BLANC is not in S7_DEV_LOGICIEL -> outsideStructure
    expect(result.outsideStructure).toHaveLength(1);
    expect(result.outsideStructure[0].code).toBe(
      "26_ISEN_MED_ISEN4_S7_TOEIC_BLANC"
    );
    expect(result.outsideStructure[0].note).toBe(15.25);
  });

  it("disables retake replacement when showRattrapages is false", () => {
    const s7 = getStructure("ISEN4", "S7", "DEV_LOGICIEL");
    const result = computeGrades(s7, {
      notations: DEMO_NOTATIONS,
      showRattrapages: false,
    });
    const ue1 = result.ues[0];
    expect(ue1.retakeApplied).toBe(false);
    const pfDev = ue1.matieres.find((m) => m.name.includes("Plateforme"));
    expect(pfDev?.moyenne).toBe(7.5);
  });

  it("supports year-prefix-tolerant matching (25_ vs 26_) and excludes longer boundaryPrefix collisions", () => {
    const structure: UeConfig[] = [
      {
        ue: "UE Test",
        ects: 5,
        matieres: [
          {
            name: "Matiere 1",
            coeff_matiere: 1,
            evaluations: [
              { name: "Eval Base", code: "26_MOD_EXAM", coeff: 1 },
              { name: "Eval TP", code: "26_MOD_EXAM_TP", coeff: 1 },
            ],
          },
        ],
      },
    ];

    const notations: Notation[] = [
      {
        date: "10/10/2025",
        code: "25_MOD_EXAM_PART1",
        name: "Base",
        note: "14",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
      {
        date: "11/10/2025",
        code: "25_MOD_EXAM_TP_1",
        name: "TP",
        note: "16",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
    ];

    const result = computeGrades(structure, { notations });
    expect(result.ues[0].matieres[0].evaluations[0].effectiveNote).toBe(14);
    expect(result.ues[0].matieres[0].evaluations[1].effectiveNote).toBe(16);
    expect(result.ues[0].moyenne).toBe(15);
  });

  it("handles float evaluation coefficients and excludes 0-ECTS UEs from semester stats", () => {
    const structure: UeConfig[] = [
      {
        ue: "UE Academic",
        ects: 4,
        matieres: [
          {
            name: "Maths",
            coeff_matiere: 1,
            evaluations: [
              { name: "DS1", code: "M_DS1", coeff: 17.5 },
              { name: "DS2", code: "M_DS2", coeff: 17.5 },
            ],
          },
        ],
      },
      {
        ue: "Notes Anticipées",
        ects: 0,
        matieres: [
          {
            name: "Anticipée",
            coeff_matiere: 1,
            evaluations: [{ name: "Eval", code: "ANT_1", coeff: 1 }],
          },
        ],
      },
    ];

    const notations: Notation[] = [
      {
        date: "01/10/2025",
        code: "M_DS1",
        name: "DS1",
        note: "10",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
      {
        date: "02/10/2025",
        code: "M_DS2",
        name: "DS2",
        note: "14",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
      {
        date: "03/10/2025",
        code: "ANT_1",
        name: "Anticipée",
        note: "2",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
    ];

    const result = computeGrades(structure, { notations });
    expect(result.stats.totalEcts).toBe(4);
    expect(result.stats.ects).toBe(4);
    expect(result.stats.moyenne).toBe(12);
    expect(result.stats.complete).toBe(true);
  });

  it("enforces eliminatory threshold (< 6.00 fails UE, 6.00 passes UE)", () => {
    const structure: UeConfig[] = [
      {
        ue: "UE Seuil",
        ects: 6,
        matieres: [
          {
            name: "M1",
            coeff_matiere: 3,
            evaluations: [{ name: "E1", code: "E1", coeff: 1 }],
          },
          {
            name: "M2",
            coeff_matiere: 1,
            evaluations: [{ name: "E2", code: "E2", coeff: 1 }],
          },
        ],
      },
    ];

    const failRes = computeGrades(structure, {
      notations: [
        {
          date: "01/10/2025",
          code: "E1",
          name: "E1",
          note: "16",
          absenceReason: "",
          comments: "",
          teachers: [],
        },
        {
          date: "01/10/2025",
          code: "E2",
          name: "E2",
          note: "5.99",
          absenceReason: "",
          comments: "",
          teachers: [],
        },
      ],
    });
    expect(failRes.ues[0].moyenne).toBeGreaterThan(10);
    expect(failRes.ues[0].hasEliminatoryNote).toBe(true);
    expect(failRes.ues[0].isValidated).toBe(false);
    expect(failRes.stats.ects).toBe(0);

    const passRes = computeGrades(structure, {
      notations: [
        {
          date: "01/10/2025",
          code: "E1",
          name: "E1",
          note: "16",
          absenceReason: "",
          comments: "",
          teachers: [],
        },
        {
          date: "01/10/2025",
          code: "E2",
          name: "E2",
          note: "6.00",
          absenceReason: "",
          comments: "",
          teachers: [],
        },
      ],
    });
    expect(passRes.ues[0].hasEliminatoryNote).toBe(false);
    expect(passRes.ues[0].isValidated).toBe(true);
    expect(passRes.stats.ects).toBe(6);
  });

  it("parses classNotations fallback 'min / avg / max' string", () => {
    const structure: UeConfig[] = [
      {
        ue: "UE1",
        ects: 5,
        matieres: [
          {
            name: "M1",
            coeff_matiere: 1,
            evaluations: [{ name: "E1", code: "26_E1", coeff: 1 }],
          },
        ],
      },
    ];
    const classNotations: ClassNotation[] = [
      {
        date: "01/10/2025",
        code: "26_E1",
        name: "E1",
        note: "5.00 / 12.25 / 19.50",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
    ];

    const result = computeGrades(structure, {
      notations: [],
      classNotations,
    });
    expect(result.ues[0].matieres[0].evaluations[0].classStats).toEqual({
      min: 5,
      avg: 12.25,
      max: 19.5,
    });
  });

  it("supports non-mutating simulator mode and computes delta", () => {
    const s7 = getStructure("ISEN4", "S7", "DEV_LOGICIEL");
    const snapshot = JSON.stringify(s7);

    const baseline = computeGrades(s7, { notations: DEMO_NOTATIONS });
    const missingEvals = baseline.ues
      .flatMap((u) => u.matieres)
      .flatMap((m) => m.evaluations)
      .filter((e) => e.source === "missing");
    expect(missingEvals.length).toBeGreaterThan(0);

    const overrides: Record<string, number> = {};
    for (const ev of missingEvals) {
      overrides[ev.id] = 18;
    }

    const simulated = computeGrades(s7, {
      notations: DEMO_NOTATIONS,
      overrides,
    });

    expect(simulated.delta).toBeDefined();
    expect(simulated.delta!).toBeGreaterThan(0);
    expect(simulated.stats.complete).toBe(true);
    expect(JSON.stringify(s7)).toBe(snapshot);
  });

  it("filters outsideStructure by semesterFilter and sorts by date descending", () => {
    const notes: Notation[] = [
      {
        date: "01/10/2025",
        code: "26_ISEN_S7_EXTRA_1",
        name: "Extra 1",
        note: "12",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
      {
        date: "15/11/2025",
        code: "26_ISEN_S7_EXTRA_2",
        name: "Extra 2",
        note: "15",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
      {
        date: "20/11/2025",
        code: "26_ISEN_S8_OTHER",
        name: "S8 Extra",
        note: "17",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
    ];

    const res = computeGrades([], {
      notations: notes,
      semesterFilter: "S7",
    });
    expect(res.outsideStructure.map((n) => n.code)).toEqual([
      "26_ISEN_S7_EXTRA_2",
      "26_ISEN_S7_EXTRA_1",
    ]);
  });

  it("prevents Step 3 cross-year-prefix collision (26_ base code must not steal 26_ sub-eval when sub-eval config uses 25_)", () => {
    const structure: UeConfig[] = [
      {
        ue: "UE Collision",
        ects: 5,
        matieres: [
          {
            name: "Module",
            coeff_matiere: 1,
            evaluations: [
              { name: "Base", code: "26_MOD_EXAM", coeff: 1 },
              { name: "TP", code: "25_MOD_EXAM_TP", coeff: 1 },
            ],
          },
        ],
      },
    ];

    const notations: Notation[] = [
      {
        date: "10/10/2025",
        code: "26_MOD_EXAM_TP_1",
        name: "TP 1",
        note: "17",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
    ];

    const res = computeGrades(structure, { notations });
    expect(res.ues[0].matieres[0].evaluations[0].effectiveNote).toBeNull();
    expect(res.ues[0].matieres[0].evaluations[1].effectiveNote).toBe(17);
  });

  it("includes unmatched _RATTRAPAGE notes (and retakes when showRattrapages is false) in outsideStructure", () => {
    const structure: UeConfig[] = [
      {
        ue: "UE1",
        ects: 5,
        matieres: [
          {
            name: "M1",
            coeff_matiere: 1,
            code_rattrapage: "26_S7_M1_RATTRAPAGE",
            evaluations: [{ name: "E1", code: "26_S7_M1_EXAM", coeff: 1 }],
          },
        ],
      },
    ];

    const notations: Notation[] = [
      {
        date: "01/10/2025",
        code: "26_S7_M1_EXAM",
        name: "E1",
        note: "8",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
      {
        date: "05/11/2025",
        code: "26_S7_M1_RATTRAPAGE",
        name: "Rattrapage M1",
        note: "14",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
      {
        date: "06/11/2025",
        code: "26_S7_OTHER_RATTRAPAGE",
        name: "Rattrapage Autre",
        note: "12",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
    ];

    const withRetakes = computeGrades(structure, {
      notations,
      showRattrapages: true,
      semesterFilter: "S7",
    });
    expect(withRetakes.outsideStructure.map((n) => n.code)).toEqual([
      "26_S7_OTHER_RATTRAPAGE",
    ]);

    const withoutRetakes = computeGrades(structure, {
      notations,
      showRattrapages: false,
      semesterFilter: "S7",
    });
    expect(withoutRetakes.outsideStructure.map((n) => n.code)).toEqual([
      "26_S7_OTHER_RATTRAPAGE",
      "26_S7_M1_RATTRAPAGE",
    ]);
  });

  it("handles Infinity, non-string/non-number runtime values, and malformed notation fields without throwing", () => {
    expect(parseGradeValue(Infinity)).toBeNull();
    expect(parseGradeValue(-Infinity)).toBeNull();
    expect(parseGradeValue({} as unknown as string)).toBeNull();
    expect(parseGradeValue(true as unknown as string)).toBeNull();
    expect(parseGradeValue([] as unknown as string)).toBeNull();

    const malformed = [
      {
        date: null,
        code: "26_S7_EXTRA",
        name: null,
        note: "14.5",
        absenceReason: null,
        comments: null,
        teachers: null,
      },
      {
        date: undefined,
        code: null,
        name: "Bad",
        note: { bad: true },
        absenceReason: "",
        comments: "",
        teachers: [],
      },
    ] as unknown as Notation[];

    const res = computeGrades([], { notations: malformed, semesterFilter: "S7" });
    expect(res.outsideStructure).toHaveLength(1);
    expect(res.outsideStructure[0].note).toBe(14.5);
    expect(res.outsideStructure[0].teachers).toEqual([]);
  });

  it("handles out-of-range overrides, coeff=0, multiple retakes (max), retake on missing eval, and delta edge cases", () => {
    const structure: UeConfig[] = [
      {
        ue: "UE Edge",
        ects: 5,
        matieres: [
          {
            name: "M1",
            coeff_matiere: 1,
            code_rattrapage: "26_M1_RATTRAPAGE",
            evaluations: [
              { name: "ZeroCoeff", code: "26_M1_Z", coeff: 0 },
              { name: "MissingEval", code: "26_M1_MISS", coeff: 1 },
            ],
          },
        ],
      },
    ];

    const notations: Notation[] = [
      {
        date: "01/10/2025",
        code: "26_M1_RATTRAPAGE_1",
        name: "R1",
        note: "11",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
      {
        date: "02/10/2025",
        code: "26_M1_RATTRAPAGE_2",
        name: "R2",
        note: "15",
        absenceReason: "",
        comments: "",
        teachers: [],
      },
    ];

    // Multiple retakes pick max (15) and replace missing evaluation, capped at 10 for UE
    const res = computeGrades(structure, {
      notations,
      overrides: {
        "0:0:0:26_M1_Z": -1,
        "0:0:1:26_M1_MISS": 25,
      },
    });
    expect(res.ues[0].matieres[0].evaluations[0].simulatedNote).toBeNull();
    expect(res.ues[0].matieres[0].evaluations[1].simulatedNote).toBeNull();
    expect(res.ues[0].matieres[0].evaluations[1].effectiveNote).toBe(15);
    expect(res.ues[0].matieres[0].evaluations[1].source).toBe("retake");
    expect(res.ues[0].moyenne).toBe(10);

    // Empty overrides -> delta undefined
    const emptyOverridesRes = computeGrades(structure, {
      notations: [],
      overrides: {},
    });
    expect(emptyOverridesRes.delta).toBeUndefined();

    // Baseline moyenne is null -> delta undefined even with valid override on missing eval?
    // Wait: if baseline is null and simulated is non-null, baseline.stats.moyenne is null so delta is undefined
    const baselineNullRes = computeGrades(structure, {
      notations: [],
      overrides: { "0:0:1:26_M1_MISS": 14 },
    });
    expect(baselineNullRes.stats.moyenne).toBe(14);
    expect(baselineNullRes.delta).toBeUndefined();
  });
});
