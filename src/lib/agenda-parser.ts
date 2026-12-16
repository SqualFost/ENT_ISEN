import type { ScheduleEvent } from "@/types/isen";

export type CourseType = "CM" | "TD" | "TP" | "EXAM" | "PROJET" | "AUTRE";

export type CourseColorKey = "cm" | "td" | "tp" | "exam" | "projet" | "autre";

export interface ParsedScheduleEvent {
  id: string;
  start: Date;
  end: Date;
  startTime: string;
  endTime: string;
  dateKey: string;
  title: string;
  courseName: string;
  teacher: string;
  room: string;
  type: CourseType;
  colorKey: CourseColorKey;
  allDay: boolean;
}

export interface CurrentOrNextCourse {
  status: "current" | "next" | "none";
  event: ParsedScheduleEvent | null;
}

function formatDateKey(date: Date): string {
  if (Number.isNaN(date.getTime())) return "1970-01-01";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTimeHHmm(date: Date): string {
  if (Number.isNaN(date.getTime())) return "00:00";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function detectCourseType(
  className: string,
  titleTypeSegment?: string
): CourseType {
  const cls = className.toLowerCase();
  if (cls.includes("est-cm") || cls.includes("est-cours")) return "CM";
  if (cls.includes("est-td")) return "TD";
  if (cls.includes("est-tp")) return "TP";
  if (
    cls.includes("est-exam") ||
    cls.includes("est-epreuve") ||
    cls.includes("est-partiel") ||
    cls.includes("est-ds")
  ) {
    return "EXAM";
  }
  if (cls.includes("est-projet")) return "PROJET";

  const seg = (titleTypeSegment ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase();
  if (
    seg === "CM" ||
    seg === "COURS" ||
    seg.includes("COURS MAGISTRAL") ||
    seg.startsWith("CM ") ||
    seg.startsWith("CM/")
  ) {
    return "CM";
  }
  if (
    seg === "TD" ||
    seg.includes("TRAVAUX DIRIG") ||
    seg.startsWith("TD ") ||
    seg.startsWith("TD/")
  ) {
    return "TD";
  }
  if (
    seg === "TP" ||
    seg.includes("TRAVAUX PRATIQ") ||
    seg.startsWith("TP ") ||
    seg.startsWith("TP/")
  ) {
    return "TP";
  }
  if (
    seg === "EXAM" ||
    seg === "DS" ||
    seg === "PARTIEL" ||
    seg === "CONTROLE" ||
    seg === "EVALUATION" ||
    seg.includes("EXAMEN") ||
    seg.includes("EPREUVE") ||
    seg.includes("PARTIEL") ||
    seg.includes("RATTRAPAGE") ||
    seg.includes("SOUTENANCE")
  ) {
    return "EXAM";
  }
  if (seg.includes("PROJET") || seg.includes("PROJECT")) return "PROJET";

  return "AUTRE";
}

function parseEventDate(raw: unknown): Date {
  if (raw instanceof Date) return raw;
  if (typeof raw !== "string") return new Date(NaN);
  const trimmed = raw.trim();
  if (!trimmed) return new Date(NaN);
  const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    return new Date(
      Number(dateOnlyMatch[1]),
      Number(dateOnlyMatch[2]) - 1,
      Number(dateOnlyMatch[3]),
      0,
      0,
      0,
      0
    );
  }
  return new Date(trimmed);
}

export function parseScheduleEvent(event: ScheduleEvent): ParsedScheduleEvent {
  const start = parseEventDate(event?.start);
  const end = parseEventDate(event?.end);

  const startTime = formatTimeHHmm(start);
  const endTime = formatTimeHHmm(end);
  const dateKey = formatDateKey(start);

  const rawTitle = typeof event?.title === "string" ? event.title : "";
  const parts = rawTitle.split(" - ");
  let courseName = rawTitle.trim();
  let teacher = "";
  let room = "";
  let titleTypeSegment: string | undefined;

  const durationIdx = parts.findIndex((p) => /^\(\d+h\d+\)$/i.test(p.trim()));
  if (durationIdx >= 5) {
    // Anchor on the `(02h00)` duration token so course titles containing " - "
    // (e.g. "Semestre 9 - Microservice & Déploiement Cloud & API") never shift
    // room / course-type indices.
    titleTypeSegment = parts[durationIdx - 1]?.trim();
    room = parts[durationIdx - 2]?.trim() || "";
    const middle = parts
      .slice(2, durationIdx - 2)
      .map((s) => s.trim())
      .filter(Boolean);

    if (
      middle.length >= 3 &&
      /^(m\.|mme|mlle|mr\.?|dr\.?|pr\.?)$/i.test(middle[middle.length - 2])
    ) {
      teacher = `${middle[middle.length - 2]} ${middle[middle.length - 1]}`;
      courseName = middle.slice(0, -2).join(" - ") || rawTitle.trim();
    } else {
      courseName = middle.join(" - ") || rawTitle.trim();
      teacher = "";
    }
  } else if (parts.length >= 7) {
    courseName = parts[2]?.trim() || rawTitle.trim();
    teacher = [parts[3]?.trim(), parts[4]?.trim()].filter(Boolean).join(" ");
    room = parts[5]?.trim() || "";
    titleTypeSegment = parts[6]?.trim();
  } else if (parts.length >= 3) {
    courseName = parts[2]?.trim() || parts[0]?.trim() || rawTitle.trim();
    teacher = parts[3]?.trim() || "";
    room = parts[4]?.trim() || "";
  }

  const className = typeof event?.className === "string" ? event.className : "";
  const type = detectCourseType(className, titleTypeSegment);
  const colorKey = type.toLowerCase() as CourseColorKey;

  return {
    id: typeof event?.id === "string" ? event.id : String(event?.id ?? ""),
    start,
    end,
    startTime,
    endTime,
    dateKey,
    title: rawTitle,
    courseName,
    teacher,
    room,
    type,
    colorKey,
    allDay: Boolean(event?.allDay),
  };
}

export function parseScheduleEvents(
  events: ScheduleEvent[]
): ParsedScheduleEvent[] {
  if (!Array.isArray(events)) return [];
  const parsed: ParsedScheduleEvent[] = [];
  for (const event of events) {
    const item = parseScheduleEvent(event);
    if (!Number.isNaN(item.start.getTime())) {
      parsed.push(item);
    }
  }
  return parsed;
}

export function groupEventsByDay(
  events: ScheduleEvent[]
): Record<string, ParsedScheduleEvent[]> {
  if (!Array.isArray(events)) return {};
  const grouped: Record<string, ParsedScheduleEvent[]> = {};

  for (const event of events) {
    const parsed = parseScheduleEvent(event);
    if (Number.isNaN(parsed.start.getTime())) continue;
    if (!grouped[parsed.dateKey]) {
      grouped[parsed.dateKey] = [];
    }
    grouped[parsed.dateKey].push(parsed);
  }

  for (const dateKey of Object.keys(grouped)) {
    grouped[dateKey].sort(
      (a, b) =>
        a.start.getTime() - b.start.getTime() ||
        a.end.getTime() - b.end.getTime()
    );
  }

  return grouped;
}

export function getCurrentOrNextCourse(
  events: ScheduleEvent[],
  now: Date = new Date()
): CurrentOrNextCourse {
  if (!Array.isArray(events)) {
    return { status: "none", event: null };
  }
  const nowMs = now.getTime();
  const parsedSorted = events
    .map(parseScheduleEvent)
    .filter(
      (ev) =>
        !Number.isNaN(ev.start.getTime()) && !Number.isNaN(ev.end.getTime())
    )
    .sort(
      (a, b) =>
        a.start.getTime() - b.start.getTime() ||
        a.end.getTime() - b.end.getTime()
    );

  const current = parsedSorted.find(
    (ev) => ev.start.getTime() <= nowMs && nowMs < ev.end.getTime()
  );
  if (current) {
    return { status: "current", event: current };
  }

  const next = parsedSorted.find((ev) => ev.start.getTime() > nowMs);
  if (next) {
    return { status: "next", event: next };
  }

  return { status: "none", event: null };
}
