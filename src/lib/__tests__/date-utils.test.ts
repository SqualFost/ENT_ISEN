import { describe, expect, it } from "vitest";
import { isAbsenceJustified } from "@/lib/date-utils";

describe("isAbsenceJustified", () => {
  it("treats empty, missing, and bare absence labels as unjustified", () => {
    expect(isAbsenceJustified("")).toBe(false);
    expect(isAbsenceJustified("   ")).toBe(false);
    expect(isAbsenceJustified(null)).toBe(false);
    expect(isAbsenceJustified(undefined)).toBe(false);
    expect(isAbsenceJustified("Absence")).toBe(false);
    expect(isAbsenceJustified("Absent")).toBe(false);
  });

  it("detects unjustified French and English variants including non excusée", () => {
    expect(isAbsenceJustified("Absence non justifiée")).toBe(false);
    expect(isAbsenceJustified("Absence non-justifiée")).toBe(false);
    expect(isAbsenceJustified("Absence injustifiée")).toBe(false);
    expect(isAbsenceJustified("Absence non excusée")).toBe(false);
    expect(isAbsenceJustified("Absence non-excusée")).toBe(false);
    expect(isAbsenceJustified("NON EXCUSEE")).toBe(false);
    expect(isAbsenceJustified("Absence inexcusée")).toBe(false);
    expect(isAbsenceJustified("Unexcused absence")).toBe(false);
  });

  it("treats justified and excused absences as justified", () => {
    expect(isAbsenceJustified("Absence justifiée")).toBe(true);
    expect(isAbsenceJustified("Absence excusée")).toBe(true);
    expect(isAbsenceJustified("Certificat médical")).toBe(true);
  });
});
