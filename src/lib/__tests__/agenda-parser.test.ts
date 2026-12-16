import { describe, expect, it } from "vitest";
import {
  getCurrentOrNextCourse,
  groupEventsByDay,
  parseScheduleEvent,
} from "@/lib/agenda-parser";
import { getDemoAgenda } from "@/lib/demo-data";
import type { ScheduleEvent } from "@/types/isen";

describe("parseScheduleEvent", () => {
  it("parses all demo agenda events into structured fields and types", () => {
    const refDate = new Date(2025, 10, 17, 9, 0, 0); // Monday 2025-11-17
    const events = getDemoAgenda(refDate);
    expect(events.length).toBeGreaterThan(0);

    const parsed = events.map(parseScheduleEvent);

    const first = parsed[0];
    expect(first.courseName).toBe("Microservices & API");
    expect(first.teacher).toBe("M. Dupont");
    expect(first.room).toBe("B204");
    expect(first.type).toBe("CM");
    expect(first.colorKey).toBe("cm");
    expect(first.startTime).toBe("08:00");
    expect(first.endTime).toBe("10:00");
    expect(first.dateKey).toBe("2025-11-17");

    const types = new Set(parsed.map((p) => p.type));
    expect(types).toEqual(new Set(["CM", "TD", "TP", "EXAM", "PROJET"]));
  });

  it("falls back gracefully on minimal or malformed ScheduleEvent.title", () => {
    const minimal: ScheduleEvent = {
      id: "min-1",
      title: "Réunion de promotion",
      start: "2025-11-20T14:00:00",
      end: "2025-11-20T15:30:00",
      allDay: false,
      editable: false,
      className: "",
    };

    const parsed = parseScheduleEvent(minimal);
    expect(parsed.courseName).toBe("Réunion de promotion");
    expect(parsed.teacher).toBe("");
    expect(parsed.room).toBe("");
    expect(parsed.type).toBe("AUTRE");
    expect(parsed.colorKey).toBe("autre");
    expect(parsed.startTime).toBe("14:00");
    expect(parsed.endTime).toBe("15:30");
  });

  it("detects type from title segment when className is empty", () => {
    const evt: ScheduleEvent = {
      id: "seg-1",
      title: "10:00 - 12:00 - Algorithmique - Mme - Martin - A101 - DS - (02h00) -  - 123",
      start: "2025-11-21T10:00:00",
      end: "2025-11-21T12:00:00",
      allDay: false,
      editable: false,
      className: "",
    };

    const parsed = parseScheduleEvent(evt);
    expect(parsed.type).toBe("EXAM");
    expect(parsed.colorKey).toBe("exam");
    expect(parsed.courseName).toBe("Algorithmique");
    expect(parsed.teacher).toBe("Mme Martin");
    expect(parsed.room).toBe("A101");
  });
});

describe("groupEventsByDay", () => {
  it("groups events by YYYY-MM-DD and sorts each day chronologically", () => {
    const events: ScheduleEvent[] = [
      {
        id: "late",
        title: "14:00 - 16:00 - Cours B - M. - A - R1 - TD - (02h00) -  - 2",
        start: "2025-11-17T14:00:00",
        end: "2025-11-17T16:00:00",
        allDay: false,
        editable: false,
        className: "est-td",
      },
      {
        id: "early",
        title: "08:00 - 10:00 - Cours A - M. - A - R1 - CM - (02h00) -  - 1",
        start: "2025-11-17T08:00:00",
        end: "2025-11-17T10:00:00",
        allDay: false,
        editable: false,
        className: "est-cm",
      },
      {
        id: "next-day",
        title: "09:00 - 11:00 - Cours C - M. - A - R2 - TP - (02h00) -  - 3",
        start: "2025-11-18T09:00:00",
        end: "2025-11-18T11:00:00",
        allDay: false,
        editable: false,
        className: "est-tp",
      },
    ];

    const grouped = groupEventsByDay(events);
    expect(Object.keys(grouped)).toEqual(["2025-11-17", "2025-11-18"]);
    expect(grouped["2025-11-17"].map((e) => e.id)).toEqual(["early", "late"]);
    expect(grouped["2025-11-18"].map((e) => e.id)).toEqual(["next-day"]);
  });
});

describe("getCurrentOrNextCourse", () => {
  it("returns current during a course, next before a course, and none after all courses", () => {
    const refDate = new Date(2025, 10, 17, 9, 0, 0); // Monday 2025-11-17
    const events = getDemoAgenda(refDate);

    // During Monday 08:00-10:00 course
    const during = getCurrentOrNextCourse(
      events,
      new Date(2025, 10, 17, 9, 15, 0)
    );
    expect(during.status).toBe("current");
    expect(during.event?.id).toBe("demo-evt-1");

    // Between Monday 10:00 and 10:15
    const beforeNext = getCurrentOrNextCourse(
      events,
      new Date(2025, 10, 17, 10, 5, 0)
    );
    expect(beforeNext.status).toBe("next");
    expect(beforeNext.event?.id).toBe("demo-evt-2");

    // After Friday's last course
    const afterAll = getCurrentOrNextCourse(
      events,
      new Date(2025, 10, 21, 18, 0, 0)
    );
    expect(afterAll.status).toBe("none");
    expect(afterAll.event).toBeNull();
  });

  it("handles exact start/end boundaries and tie-breaks equal start times by end time", () => {
    const events: ScheduleEvent[] = [
      {
        id: "longer",
        title: "08:00 - 11:00 - Long - M. - A - R1 - CM - (03h00) -  - 1",
        start: "2025-11-17T08:00:00",
        end: "2025-11-17T11:00:00",
        allDay: false,
        editable: false,
        className: "est-cm",
      },
      {
        id: "shorter",
        title: "08:00 - 09:00 - Short - M. - A - R2 - TD - (01h00) -  - 2",
        start: "2025-11-17T08:00:00",
        end: "2025-11-17T09:00:00",
        allDay: false,
        editable: false,
        className: "est-td",
      },
    ];

    const grouped = groupEventsByDay(events);
    expect(grouped["2025-11-17"].map((e) => e.id)).toEqual([
      "shorter",
      "longer",
    ]);

    // Exactly at start -> current
    const atStart = getCurrentOrNextCourse(
      events,
      new Date(2025, 10, 17, 8, 0, 0)
    );
    expect(atStart.status).toBe("current");
    expect(atStart.event?.id).toBe("shorter");

    // Exactly at end of all -> none
    const atEnd = getCurrentOrNextCourse(
      events,
      new Date(2025, 10, 17, 11, 0, 0)
    );
    expect(atEnd.status).toBe("none");
  });
});

describe("adversarial agenda-parser edge cases", () => {
  it("parses date-only start strings in local time without UTC midnight day-shift", () => {
    const evt: ScheduleEvent = {
      id: "allday-1",
      title: "Journée Portes Ouvertes",
      start: "2025-11-17",
      end: "2025-11-17",
      allDay: true,
      editable: false,
      className: "",
    };

    const parsed = parseScheduleEvent(evt);
    expect(parsed.dateKey).toBe("2025-11-17");
    expect(parsed.start.getFullYear()).toBe(2025);
    expect(parsed.start.getMonth()).toBe(10);
    expect(parsed.start.getDate()).toBe(17);
  });

  it("filters out invalid start dates in groupEventsByDay and handles malformed null fields", () => {
    const events = [
      {
        id: "bad-date",
        title: null,
        start: "not-a-date",
        end: "not-a-date",
        allDay: false,
        editable: false,
        className: null,
      },
      {
        id: "good-3parts",
        title: "09:00 - 10:00 - Maths - M. Jean - B101",
        start: "2025-11-17T09:00:00",
        end: "2025-11-17T10:00:00",
        allDay: false,
        editable: false,
        className: "",
      },
    ] as unknown as ScheduleEvent[];

    const grouped = groupEventsByDay(events);
    expect(grouped["1970-01-01"]).toBeUndefined();
    expect(Object.keys(grouped)).toEqual(["2025-11-17"]);
    expect(grouped["2025-11-17"][0].courseName).toBe("Maths");
    expect(grouped["2025-11-17"][0].teacher).toBe("M. Jean");
    expect(grouped["2025-11-17"][0].room).toBe("B101");
  });

  it("detects CM, TD, TP, EXAM, PARTIEL, EXAMEN, PROJET, PROJECT from titleTypeSegment", () => {
    const cases: Array<[string, string]> = [
      ["CM", "CM"],
      ["TD", "TD"],
      ["TP", "TP"],
      ["EXAM", "EXAM"],
      ["PARTIEL", "EXAM"],
      ["EXAMEN", "EXAM"],
      ["PROJET", "PROJET"],
      ["PROJECT", "PROJET"],
    ];

    for (const [seg, expected] of cases) {
      const parsed = parseScheduleEvent({
        id: seg,
        title: `08:00 - 10:00 - Cours - M. - A - R1 - ${seg} - (02h00) -  - 1`,
        start: "2025-11-17T08:00:00",
        end: "2025-11-17T10:00:00",
        allDay: false,
        editable: false,
        className: "",
      });
      expect(parsed.type).toBe(expected);
    }
  });

  it("parses real 6-part WebAurion titles with room, French course type, and duration", () => {
    const evt: ScheduleEvent = {
      id: "real-1",
      title: "08:00 - 12:00 - Automatique - 317 - Cours magistral - (04h00) - ",
      start: "2026-11-30T08:00:00+0100",
      end: "2026-11-30T12:00:00+0100",
      allDay: false,
      editable: false,
      className: "",
    };

    const parsed = parseScheduleEvent(evt);
    expect(parsed.courseName).toBe("Automatique");
    expect(parsed.room).toBe("317");
    expect(parsed.teacher).toBe("");
    expect(parsed.type).toBe("CM");
    expect(parsed.colorKey).toBe("cm");
  });

  it("preserves full courseName, room, and EXAM/CM type when courseName contains ' - '", () => {
    const examEvt: ScheduleEvent = {
      id: "real-exam-hyphen",
      title:
        "13:30 - 15:30 - Semestre 9 - Microservice & Déploiement Cloud & API - 102 DS, 110 DS - Examen - (02h00) - ",
      start: "2027-01-08T13:30:00+0100",
      end: "2027-01-08T15:30:00+0100",
      allDay: false,
      editable: false,
      className: "",
    };

    const parsedExam = parseScheduleEvent(examEvt);
    expect(parsedExam.courseName).toBe(
      "Semestre 9 - Microservice & Déploiement Cloud & API"
    );
    expect(parsedExam.room).toBe("102 DS, 110 DS");
    expect(parsedExam.type).toBe("EXAM");
    expect(parsedExam.colorKey).toBe("exam");

    const cmEvt: ScheduleEvent = {
      id: "real-cm-hyphen",
      title:
        "08:00 - 10:00 - Semestre 9 - UE1 - Systèmes distribués - Amphi A - Cours magistral - (02h00) - ",
      start: "2027-01-08T08:00:00+0100",
      end: "2027-01-08T10:00:00+0100",
      allDay: false,
      editable: false,
      className: "",
    };

    const parsedCm = parseScheduleEvent(cmEvt);
    expect(parsedCm.courseName).toBe("Semestre 9 - UE1 - Systèmes distribués");
    expect(parsedCm.room).toBe("Amphi A");
    expect(parsedCm.type).toBe("CM");
    expect(parsedCm.colorKey).toBe("cm");
  });
});
