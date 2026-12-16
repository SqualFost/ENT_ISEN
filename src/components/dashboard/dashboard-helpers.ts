import type {
  Absence,
  ClassNotation,
  Notation,
  PersonalInformations,
  ScheduleEvent,
} from "@/types/isen";

import { getWeekBounds } from "@/lib/date-utils";

export {
  formatDurationShort,
  formatTotalMinutes,
  getWeekBounds,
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

export function getCurrentWeekBounds(anchor: Date = new Date()): {
  monday: Date;
  startMs: number;
  endMs: number;
  days: Date[];
} {
  const { monday, startMs, endMs, days6 } = getWeekBounds(anchor);
  return { monday, startMs, endMs, days: days6 };
}
