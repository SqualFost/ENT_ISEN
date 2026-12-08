import type {
  Absence,
  ClassNotation,
  Notation,
  PersonalInformations,
  ScheduleEvent,
} from "@/types/isen";

export {
  formatDurationShort,
  formatTotalMinutes,
  isAbsenceJustified,
  parseDurationMinutes,
  parseFrenchDateMs,
  toDateKey,
} from "@/lib/date-utils";

export interface DashboardData {
  personalInfo: PersonalInformations | null;
  agenda: ScheduleEvent[];
  notations: Notation[];
  classNotations: ClassNotation[];
  absences: Absence[];
}

export interface RecentGradeItem {
  notation: Notation;
  value: number;
  dateMs: number;
  classAvg: number | null;
}

export interface AbsenceStatsSummary {
  total: number;
  durationLabel: string;
  unjustifiedDurationLabel: string;
  unjustified: number;
  justified: number;
}

export function getCurrentWeekBounds(): {
  monday: Date;
  startMs: number;
  endMs: number;
  days: Date[];
} {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = monday.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  monday.setDate(monday.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const days = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });

  return { monday, startMs: monday.getTime(), endMs: sunday.getTime(), days };
}
