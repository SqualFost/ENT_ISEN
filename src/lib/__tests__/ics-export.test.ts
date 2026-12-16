import { describe, expect, it } from "vitest";
import {
  buildIcsContent,
  buildWebAurionIcsUrls,
  foldIcsLine,
} from "@/lib/ics-export";
import type { ParsedScheduleEvent } from "@/lib/agenda-parser";

describe("buildWebAurionIcsUrls", () => {
  it("uses login username directly (stripping email domain if present)", () => {
    const res = buildWebAurionIcsUrls({
      username: "matteo.alerte@isen.yncrea.fr",
      firstName: "Mattéo",
      lastName: "Alerte",
    });

    expect(res).not.toBeNull();
    expect(res?.slug).toBe("matteo.alerte");
    expect(res?.httpsUrl).toBe(
      "https://ent.isen-mediterranee.fr/webaurion/ICS/matteo.alerte.ics"
    );
    expect(res?.webcalUrl).toBe(
      "webcal://ent.isen-mediterranee.fr/webaurion/ICS/matteo.alerte.ics"
    );
    expect(res?.googleCalendarUrl).toContain("calendar.google.com/calendar/r?cid=");
  });

  it("falls back to normalized firstName.lastName when username is missing", () => {
    const res = buildWebAurionIcsUrls({
      firstName: "Élodie",
      lastName: "De La Fontaine",
    });

    expect(res?.slug).toBe("elodie.de-la-fontaine");
    expect(res?.httpsUrl).toBe(
      "https://ent.isen-mediterranee.fr/webaurion/ICS/elodie.de-la-fontaine.ics"
    );
  });

  it("returns null when no identity is available", () => {
    expect(buildWebAurionIcsUrls({})).toBeNull();
  });
});

describe("buildIcsContent & RFC 5545 compliance", () => {
  it("formats allDay events with VALUE=DATE without UTC day-shift and folds lines > 75 UTF-8 octets", () => {
    const allDayStart = new Date(2026, 11, 3, 0, 0, 0);
    const allDayEnd = new Date(2026, 11, 3, 23, 59, 59);
    const longEvent: ParsedScheduleEvent = {
      id: "ev-allday-1",
      start: allDayStart,
      end: allDayEnd,
      startTime: "00:00",
      endTime: "23:59",
      dateKey: "2026-12-03",
      title: "Journée Portes Ouvertes",
      courseName:
        "Journée Portes Ouvertes et Conférence Ingénierie Numérique Méditerranée Toulon",
      teacher: "M. DUPONT Jean-Baptiste",
      room: "Amphithéâtre Maison du Numérique et de l'Innovation",
      type: "AUTRE",
      colorKey: "autre",
      allDay: true,
    };

    const ics = buildIcsContent([longEvent]);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261203");
    expect(ics).toContain("DTEND;VALUE=DATE:20261204");

    const encoder = new TextEncoder();
    for (const physicalLine of ics.split("\r\n")) {
      expect(encoder.encode(physicalLine).length).toBeLessThanOrEqual(75);
    }

    // Multi-byte UTF-8 characters must never be split mid-codepoint
    const accented =
      "SUMMARY:" + "Épreuve d'électronique avancée & systèmes embarqués ".repeat(3);
    const folded = foldIcsLine(accented);
    expect(folded.replace(/\r\n /g, "")).toBe(accented);
  });
});
