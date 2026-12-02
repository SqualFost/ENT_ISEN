import type { CurriculumCatalog, UeConfig } from "@/types/isen";

import structureCatalogJson from "./structure.json";
import annee1S1Cin from "./annee_1/S1_CIN.json";
import annee1S2Cin from "./annee_1/S2_CIN.json";
import annee3S5Biost from "./annee_3/S5_BIOST.json";
import annee3S5CinUi from "./annee_3/S5_CIN_UI.json";
import annee3S5CpgeUe from "./annee_3/S5_CPGE_UE.json";
import annee3S6BiostCpgeUe from "./annee_3/S6_BIOST_CPGE_UE.json";
import annee3S6CinUi from "./annee_3/S6_CIN_UI.json";
import annee4S7Cyber from "./annee_4/S7_CYBER.json";
import annee4S7DevLogiciel from "./annee_4/S7_DEV_LOGICIEL.json";
import annee4S7Embedded from "./annee_4/S7_EMBEDDED.json";
import annee4S7ESante from "./annee_4/S7_E_SANTE.json";
import annee4S7Iot from "./annee_4/S7_IOT.json";
import annee4S7Robotique from "./annee_4/S7_ROBOTIQUE.json";
import annee4S7Smart from "./annee_4/S7_SMART.json";
import annee4S8Cyber from "./annee_4/S8_CYBER.json";
import annee4S8DevLogiciel from "./annee_4/S8_DEV_LOGICIEL.json";
import annee4S8Embedded from "./annee_4/S8_EMBEDDED.json";
import annee4S8ESante from "./annee_4/S8_E_SANTE.json";
import annee4S8Iot from "./annee_4/S8_IOT.json";
import annee4S8Robotique from "./annee_4/S8_ROBOTIQUE.json";
import annee4S8Smart from "./annee_4/S8_SMART.json";
import annee4Isena4S7 from "./annee_4_isena4/S7_ISENA4.json";
import annee4Isena4S8 from "./annee_4_isena4/S8_ISENA4.json";

export interface StructureSelection {
  year: string;
  semester: string;
  major: string;
}

export interface CursusEntry extends StructureSelection {
  key: string;
  ues: UeConfig[];
}

export const CURRICULUM_CATALOG: CurriculumCatalog =
  structureCatalogJson as CurriculumCatalog;

export const ALL_STRUCTURES: Record<string, UeConfig[]> = {
  "annee_1/S1_CIN": annee1S1Cin as UeConfig[],
  "annee_1/S2_CIN": annee1S2Cin as UeConfig[],
  "annee_3/S5_BIOST": annee3S5Biost as UeConfig[],
  "annee_3/S5_CIN_UI": annee3S5CinUi as UeConfig[],
  "annee_3/S5_CPGE_UE": annee3S5CpgeUe as UeConfig[],
  "annee_3/S6_BIOST_CPGE_UE": annee3S6BiostCpgeUe as UeConfig[],
  "annee_3/S6_CIN_UI": annee3S6CinUi as UeConfig[],
  "annee_4/S7_CYBER": annee4S7Cyber as UeConfig[],
  "annee_4/S7_DEV_LOGICIEL": annee4S7DevLogiciel as UeConfig[],
  "annee_4/S7_EMBEDDED": annee4S7Embedded as UeConfig[],
  "annee_4/S7_E_SANTE": annee4S7ESante as UeConfig[],
  "annee_4/S7_IOT": annee4S7Iot as UeConfig[],
  "annee_4/S7_ROBOTIQUE": annee4S7Robotique as UeConfig[],
  "annee_4/S7_SMART": annee4S7Smart as UeConfig[],
  "annee_4/S8_CYBER": annee4S8Cyber as UeConfig[],
  "annee_4/S8_DEV_LOGICIEL": annee4S8DevLogiciel as UeConfig[],
  "annee_4/S8_EMBEDDED": annee4S8Embedded as UeConfig[],
  "annee_4/S8_E_SANTE": annee4S8ESante as UeConfig[],
  "annee_4/S8_IOT": annee4S8Iot as UeConfig[],
  "annee_4/S8_ROBOTIQUE": annee4S8Robotique as UeConfig[],
  "annee_4/S8_SMART": annee4S8Smart as UeConfig[],
  "annee_4_isena4/S7_ISENA4": annee4Isena4S7 as UeConfig[],
  "annee_4_isena4/S8_ISENA4": annee4Isena4S8 as UeConfig[],
};

export function getYears(): string[] {
  return Object.entries(CURRICULUM_CATALOG.annee)
    .filter(([, semesters]) => Object.keys(semesters).length > 0)
    .map(([year]) => year);
}

export function getSemesters(year: string): string[] {
  const semesters = CURRICULUM_CATALOG.annee[year];
  if (!semesters) return [];
  return Object.keys(semesters);
}

export function getMajors(year: string, semester: string): string[] {
  const majors = CURRICULUM_CATALOG.annee[year]?.[semester];
  if (!majors) return [];
  return Object.keys(majors);
}

export function resolveStructureKey(
  year: string,
  semester: string,
  major: string
): string | null {
  const url = CURRICULUM_CATALOG.annee[year]?.[semester]?.[major];
  if (!url) return null;
  const match = url.match(/structures_notes\/(.+)\.json$/);
  if (!match?.[1]) return null;
  return match[1] in ALL_STRUCTURES ? match[1] : null;
}

export function getStructure(
  year: string,
  semester: string,
  major: string
): UeConfig[] {
  const key = resolveStructureKey(year, semester, major);
  if (!key) return [];
  return ALL_STRUCTURES[key] ?? [];
}

export function getAllCursusEntries(): CursusEntry[] {
  const entries: CursusEntry[] = [];
  for (const year of getYears()) {
    for (const semester of getSemesters(year)) {
      for (const major of getMajors(year, semester)) {
        const key = resolveStructureKey(year, semester, major);
        if (!key) continue;
        entries.push({
          year,
          semester,
          major,
          key,
          ues: ALL_STRUCTURES[key] ?? [],
        });
      }
    }
  }
  return entries;
}
