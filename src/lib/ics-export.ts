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

function formatIcsLocalDate(date: Date): string {
  return (
    date.getFullYear() +
    pad2(date.getMonth() + 1) +
    pad2(date.getDate())
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * RFC 5545 §3.1 line folding: content lines longer than 75 UTF-8 octets
 * are folded on safe codepoint boundaries using CRLF + single space (`\r\n `).
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) {
    return line;
  }

  const segments: string[] = [];
  let current = "";
  let currentBytes = 0;
  let maxBytes = 75;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > maxBytes && current.length > 0) {
      segments.push(current);
      current = ch;
      currentBytes = chBytes;
      maxBytes = 74; // continuation lines begin with 1 leading space octet
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    segments.push(current);
  }
  return segments.join("\r\n ");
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
    if (ev.allDay) {
      const startDayStr = formatIcsLocalDate(ev.start);
      let endDate =
        Number.isNaN(ev.end.getTime()) || ev.end.getTime() <= ev.start.getTime()
          ? new Date(
              ev.start.getFullYear(),
              ev.start.getMonth(),
              ev.start.getDate() + 1
            )
          : ev.end;
      if (formatIcsLocalDate(endDate) === startDayStr) {
        endDate = new Date(
          ev.start.getFullYear(),
          ev.start.getMonth(),
          ev.start.getDate() + 1
        );
      }
      lines.push(`DTSTART;VALUE=DATE:${startDayStr}`);
      lines.push(`DTEND;VALUE=DATE:${formatIcsLocalDate(endDate)}`);
    } else {
      lines.push(`DTSTART:${formatIcsDateUtc(ev.start)}`);
      lines.push(`DTEND:${formatIcsDateUtc(ev.end)}`);
    }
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
  return lines.map(foldIcsLine).join("\r\n");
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
