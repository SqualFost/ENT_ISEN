import { getSemesters, getStructure } from "@/data/structures_notes";
import type { AnnaleItem } from "./annales-types";

function normalizeSubjectName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function getEvaluationCodesForSubject(
  year: string,
  semester: string,
  major: string,
  subjectName: string
): string[] {
  const target = normalizeSubjectName(subjectName);
  const ues = getStructure(year, semester, major);
  const codes: string[] = [];
  for (const ue of ues) {
    for (const mat of ue.matieres) {
      if (normalizeSubjectName(mat.name) === target) {
        for (const ev of mat.evaluations) {
          if (ev.code && ev.code.trim()) {
            codes.push(ev.code.trim());
          }
        }
      }
    }
  }
  return codes;
}

export interface CursusSubjectMatcher {
  year: string;
  major: string;
  matches: (item: Pick<AnnaleItem, "year" | "major" | "semester" | "subject">) => boolean;
}

/**
 * Builds a matcher for a student's (year, major) using `structures_notes`.
 * An annale is visible if:
 *  1. It belongs to the same academic year (`item.year === year`), AND
 *  2. Either:
 *     - It was uploaded for the student's own specialty (`item.major === major`), OR
 *     - Its subject name matches one of the student's subjects in that year (e.g. STM32 EDGE, Linux Shell), OR
 *     - Its WebAurion evaluation code matches one of the student's subjects in that year
 *       (handles shared courses with slightly different titles across specialties, e.g.
 *       "Microservice & API IOT" <-> "Microservice & API", or "Batterie - Gestion de consommation"
 *       <-> "Etude et gestion de la consommation").
 */
export function createCursusSubjectMatcher(
  year: string,
  major: string
): CursusSubjectMatcher {
  const studentSubjectNames = new Set<string>();
  const studentEvalCodes = new Set<string>();

  for (const sem of getSemesters(year)) {
    const ues = getStructure(year, sem, major);
    for (const ue of ues) {
      for (const mat of ue.matieres) {
        if (mat.name) {
          studentSubjectNames.add(normalizeSubjectName(mat.name));
        }
        for (const ev of mat.evaluations) {
          if (ev.code && ev.code.trim()) {
            studentEvalCodes.add(ev.code.trim());
          }
        }
      }
    }
  }

  return {
    year,
    major,
    matches(item) {
      if (item.year !== year) return false;
      if (item.major === major) return true;

      if (studentSubjectNames.has(normalizeSubjectName(item.subject))) {
        return true;
      }

      const itemCodes = getEvaluationCodesForSubject(
        item.year,
        item.semester,
        item.major,
        item.subject
      );
      for (const code of itemCodes) {
        if (studentEvalCodes.has(code)) return true;
      }

      return false;
    },
  };
}
