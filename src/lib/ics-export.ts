import type { ParsedScheduleEvent } from "@/lib/agenda-parser";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatIcsDateUtc(date: Date): string {
  return (
    date.getUTCFullYear() +
    pad2(date.getUTCMonth() + 1) +
    pad2(date.getUTCDate()) +
    "T" +
    pad2(date.getUTCHours()) +
    pad2(date.getUTCMinutes()) +
    pad2(date.getUTCSeconds()) +
    "Z"
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

export function buildIcsContent(events: ParsedScheduleEvent[]): string {
  const nowStamp = formatIcsDateUtc(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ENT ISEN Mediterranee//WebAurion Agenda//FR",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:ENT ISEN Mediterranee",
  ];

  for (const ev of events) {
    const uid = `${ev.id || ev.start.getTime()}@ent-isen-mediterranee`;
    const summary = `[${ev.type}] ${ev.courseName}`;
    const descParts = [
      ev.teacher ? `Enseignant : ${ev.teacher}` : "",
      ev.room ? `Salle : ${ev.room}` : "",
    ].filter(Boolean);

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${escapeIcsText(uid)}`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${formatIcsDateUtc(ev.start)}`);
    lines.push(`DTEND:${formatIcsDateUtc(ev.end)}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    if (ev.room) {
      lines.push(`LOCATION:${escapeIcsText(ev.room)}`);
    }
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`);
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export const WEBAURION_ICS_BASE_URL =
  "https://ent.isen-mediterranee.fr/webaurion/ICS";

export interface WebAurionIcsUrls {
  slug: string;
  httpsUrl: string;
  webcalUrl: string;
  googleCalendarUrl: string;
}

function normalizeNamePart(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9._-]/g, "");
}

/**
 * Resolves the student's native WebAurion ICS subscription URLs
 * (`https://ent.isen-mediterranee.fr/webaurion/ICS/<prenom.nom>.ics`).
 * Prefers the login username (stripping `@domain` if an email was entered),
 * falling back to normalized `firstName.lastName`.
 */
export function buildWebAurionIcsUrls(params: {
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}): WebAurionIcsUrls | null {
  let slug = "";

  const rawUser = params.username?.trim() ?? "";
  if (rawUser) {
    const localPart = rawUser.includes("@") ? rawUser.split("@")[0] : rawUser;
    const cleaned = normalizeNamePart(localPart);
    if (cleaned.includes(".")) {
      slug = cleaned;
    }
  }

  if (!slug && params.firstName && params.lastName) {
    const fn = normalizeNamePart(params.firstName);
    const ln = normalizeNamePart(params.lastName);
    if (fn && ln) {
      slug = `${fn}.${ln}`;
    }
  }

  if (!slug) return null;

  const httpsUrl = `${WEBAURION_ICS_BASE_URL}/${slug}.ics`;
  const webcalUrl = httpsUrl.replace(/^https:\/\//, "webcal://");
  const googleCalendarUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`;

  return { slug, httpsUrl, webcalUrl, googleCalendarUrl };
}

export function getStoredWebAurionUsername(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem("isen_last_user");
  } catch {
    return null;
  }
}

export function downloadIcsFile(
  events: ParsedScheduleEvent[],
  filename = "ent-isen-agenda.ics"
): void {
  const content = buildIcsContent(events);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
