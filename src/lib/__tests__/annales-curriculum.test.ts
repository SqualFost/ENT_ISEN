import { describe, expect, it } from "vitest";
import { createCursusSubjectMatcher } from "@/lib/annales-curriculum";

describe("createCursusSubjectMatcher", () => {
  it("shows shared tronc-commun subjects across specialties in the same year", () => {
    const robotiqueMatcher = createCursusSubjectMatcher("ISEN4", "ROBOTIQUE");

    // Uploaded by IOT for STM32 EDGE -> Robotique also has STM32 EDGE
    expect(
      robotiqueMatcher.matches({
        year: "ISEN4",
        major: "IOT",
        semester: "S7",
        subject: "STM32 EDGE",
      })
    ).toBe(true);

    // Uploaded by DEV_LOGICIEL for Linux Shell -> Robotique also has Linux Shell
    expect(
      robotiqueMatcher.matches({
        year: "ISEN4",
        major: "DEV_LOGICIEL",
        semester: "S7",
        subject: "Linux Shell",
      })
    ).toBe(true);
  });

  it("matches shared subjects with different titles via WebAurion evaluation codes", () => {
    const robotiqueMatcher = createCursusSubjectMatcher("ISEN4", "ROBOTIQUE");
    const devMatcher = createCursusSubjectMatcher("ISEN4", "DEV_LOGICIEL");

    // IOT: "Etude et gestion de la consommation" <-> Robotique: "Batterie - Gestion de consommation"
    expect(
      robotiqueMatcher.matches({
        year: "ISEN4",
        major: "IOT",
        semester: "S7",
        subject: "Etude et gestion de la consommation",
      })
    ).toBe(true);

    // IOT: "Microservice & API IOT" <-> DEV_LOGICIEL: "Microservice & API"
    expect(
      devMatcher.matches({
        year: "ISEN4",
        major: "IOT",
        semester: "S7",
        subject: "Microservice & API IOT",
      })
    ).toBe(true);
  });

  it("hides specialty-specific subjects from other majors and hides other years", () => {
    const robotiqueMatcher = createCursusSubjectMatcher("ISEN4", "ROBOTIQUE");

    // Java avancé is DEV_LOGICIEL-only -> hidden from Robotique
    expect(
      robotiqueMatcher.matches({
        year: "ISEN4",
        major: "DEV_LOGICIEL",
        semester: "S7",
        subject: "Java avancé",
      })
    ).toBe(false);

    // Different year (N3) -> always hidden from ISEN4
    expect(
      robotiqueMatcher.matches({
        year: "N3",
        major: "CIN/UI",
        semester: "S5",
        subject: "Linux Shell",
      })
    ).toBe(false);
  });

  it("always shows custom subjects uploaded for the student's own specialty", () => {
    const devMatcher = createCursusSubjectMatcher("ISEN4", "DEV_LOGICIEL");

    expect(
      devMatcher.matches({
        year: "ISEN4",
        major: "DEV_LOGICIEL",
        semester: "S7",
        subject: "Matière personnalisée",
      })
    ).toBe(true);
  });
});
