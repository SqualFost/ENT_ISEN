import { describe, expect, it } from "vitest";
import {
  DEMO_ABSENCES,
  DEMO_CLASS_NOTATIONS,
  DEMO_EVENT_DETAILS,
  DEMO_NOTATIONS,
  DEMO_PERSONAL_INFORMATIONS,
  getDemoAgenda,
  getDemoEventDetails,
} from "@/lib/demo-data";

describe("demo-data", () => {
  describe("DEMO_NOTATIONS", () => {
    it("contains valid S7_DEV_LOGICIEL codes, rattrapage pair, and out-of-structure _S7_ note", () => {
      const codes = new Set(DEMO_NOTATIONS.map((n) => n.code));

      expect(codes.has("26_ISEN_MED_ISEN4_S7_GENERATIVE_IA_EXAMEN")).toBe(true);
      expect(codes.has("26_ISEN_MED_ISEN4_S7_PF_DEV_EXAMEN")).toBe(true);
      expect(codes.has("26_ISEN_MED_ISEN4_S7_PF_DEV_RATTRAPAGE")).toBe(true);
      expect(
        codes.has("26_ISEN_MED_ISEN4_S7_PROJET_Avancement_MIPAROURS")
      ).toBe(true);
      expect(codes.has("26_ISEN_MED_ISEN4_S7_PROJET_RECETTE")).toBe(true);
      // Projet SOUTENANCE intentionally ungraded so Projet Technique is partial/simulatable
      expect(codes.has("26_ISEN_MED_ISEN4_S7_PROJET_SOUTENANCE")).toBe(false);
      // Out-of-structure note containing _S7_
      expect(codes.has("26_ISEN_MED_ISEN4_S7_TOEIC_BLANC")).toBe(true);

      for (const item of DEMO_NOTATIONS) {
        const numeric = Number.parseFloat(item.note.replace(",", "."));
        expect(Number.isNaN(numeric)).toBe(false);
        expect(numeric).toBeGreaterThanOrEqual(0);
        expect(numeric).toBeLessThanOrEqual(20);
        expect(item.date).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      }
    });
  });

  describe("DEMO_CLASS_NOTATIONS", () => {
    it("matches DEMO_NOTATIONS codes with valid min / avg / max format", () => {
      const classByCode = new Map(
        DEMO_CLASS_NOTATIONS.map((item) => [item.code, item])
      );

      for (const notation of DEMO_NOTATIONS) {
        const cls = classByCode.get(notation.code);
        expect(cls).toBeDefined();
        expect(cls!.note).toMatch(/^\d+(\.\d+)? \/ \d+(\.\d+)? \/ \d+(\.\d+)?$/);
        expect(typeof cls!.min).toBe("number");
        expect(typeof cls!.average).toBe("number");
        expect(typeof cls!.max).toBe("number");
        expect(Number(cls!.min)).toBeLessThanOrEqual(Number(cls!.average));
        expect(Number(cls!.average)).toBeLessThanOrEqual(Number(cls!.max));
      }
    });
  });

  describe("getDemoAgenda & getDemoEventDetails", () => {
    it("generates Mon-Fri events for the week of a given reference date", () => {
      // Wednesday 2026-12-02
      const refDate = new Date(2026, 11, 2, 10, 0, 0);
      const events = getDemoAgenda(refDate);

      expect(events.length).toBeGreaterThanOrEqual(10);

      for (const evt of events) {
        const start = new Date(evt.start);
        const end = new Date(evt.end);
        expect(Number.isNaN(start.getTime())).toBe(false);
        expect(Number.isNaN(end.getTime())).toBe(false);
        expect(end.getTime()).toBeGreaterThan(start.getTime());

        // Monday (2026-11-30) through Friday (2026-12-04)
        const day = start.getDay();
        expect(day).toBeGreaterThanOrEqual(1);
        expect(day).toBeLessThanOrEqual(5);

        // Exact ISEN WebAurion title format
        expect(evt.title).toMatch(
          /^\d{2}:\d{2} - \d{2}:\d{2} - .+ - .+ - .+ - .+ - (CM|TD|TP|EXAM|PROJET) - \(\d{2}h\d{2}\)/
        );

        // Every event resolves in getDemoEventDetails and DEMO_EVENT_DETAILS
        const details = getDemoEventDetails(evt.id, refDate);
        expect(details).not.toBeNull();
        expect(details!.id).toBe(evt.id);
        expect(details!.start).toBe(evt.start);
        expect(details!.end).toBe(evt.end);
        expect(DEMO_EVENT_DETAILS[evt.id]).toBeDefined();
      }
    });

    it("returns null for unknown eventId", () => {
      expect(getDemoEventDetails("non-existent-id")).toBeNull();
    });
  });

  describe("DEMO_ABSENCES & DEMO_PERSONAL_INFORMATIONS", () => {
    it("contains both justified and unjustified absences", () => {
      expect(DEMO_ABSENCES.length).toBeGreaterThanOrEqual(3);
      const reasons = DEMO_ABSENCES.map((a) => a.reason.toLowerCase());
      expect(reasons.some((r) => r.includes("justifiée") && !r.includes("non"))).toBe(
        true
      );
      expect(reasons.some((r) => r.includes("non justifiée"))).toBe(true);
    });

    it("provides a complete student profile", () => {
      expect(DEMO_PERSONAL_INFORMATIONS.firstName).toBe("Lucas");
      expect(DEMO_PERSONAL_INFORMATIONS.name).toBe("Martin");
      expect(DEMO_PERSONAL_INFORMATIONS.personalEmail).toContain("@");
      expect(DEMO_PERSONAL_INFORMATIONS.bac.year).toBe("2022");
      expect(DEMO_PERSONAL_INFORMATIONS.haveAcknowledgeGlobalRules).toBe(true);
      expect(DEMO_PERSONAL_INFORMATIONS.haveAcknowledgeStudentLifeCharter).toBe(
        true
      );
      expect(DEMO_PERSONAL_INFORMATIONS.canIsenUsePersonalImage).toBe(true);
    });
  });
});
