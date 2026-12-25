/**
 * Shared pure date, week-bound, duration, and absence-status helpers used across
 * auth, dashboard, agenda, notes, and absences views.
 */

export interface CanonicalWeekBounds {
  monday: Date;
  sunday: Date;
  startMs: number;
  endMs: number;
  days6: Date[];
  days7: Date[];
}

export function getWeekBounds(anchor: Date = new Date()): CanonicalWeekBounds {
  const monday = new Date(
    anchor.getFullYear(),
    anchor.getMonth(),
    anchor.getDate()
  );
  const day = monday.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  monday.setDate(monday.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const days7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });

  return {
    monday,
    sunday,
    startMs: monday.getTime(),
    endMs: sunday.getTime(),
    days6: days7.slice(0, 6),
    days7,
  };
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseFrenchDateMs(dateStr: unknown): number {
  if (typeof dateStr !== "string") return 0;
  const m = dateStr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return 0;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
}

export function parseDurationMinutes(duration: unknown): number {
  if (typeof duration !== "string") return 0;
  const m = duration.trim().match(/^(\d+)\s*[:hH]\s*(\d{1,2})$/);
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function formatTotalMinutes(totalMin: number, compact = false): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (m === 0) return `${h} h`;
  const mm = String(m).padStart(2, "0");
  return compact ? `${h}h${mm}` : `${h} h ${mm}`;
}

export function formatDurationShort(start: Date, end: Date): string {
  const mins = Math.max(
    0,
    Math.round((end.getTime() - start.getTime()) / 60_000)
  );
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, "0")}`;
}

export function isAbsenceJustified(reason: unknown): boolean {
  if (typeof reason !== "string") return false;
  const lower = reason.trim().toLowerCase();
  if (!lower) return false;
  if (
    lower === "absence" ||
    lower === "absent" ||
    lower.includes("non justifi") ||
    lower.includes("non-justifi") ||
    lower.includes("injustifi") ||
    lower.includes("non excus") ||
    lower.includes("non-excus") ||
    lower.includes("inexcus") ||
    lower.includes("unexcused")
  ) {
    return false;
  }
  return true;
}
