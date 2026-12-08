import { addDays } from "date-fns";
import type { CourseColorKey, ParsedScheduleEvent } from "@/lib/agenda-parser";
export { toDateKey } from "@/lib/date-utils";

export const DAY_LABELS_SHORT = ["L", "M", "M", "J", "V", "S", "D"];
export const START_HOUR = 8;
export const END_HOUR = 19;
export const DESKTOP_HOUR_HEIGHT = 56;
export const MOBILE_HOUR_HEIGHT = 54;

export const FILTER_TYPES: {
  key: CourseColorKey;
  code: string;
  label: string;
}[] = [
  { key: "cm", code: "CM", label: "Cours magistral" },
  { key: "td", code: "TD", label: "Travaux dirigés" },
  { key: "tp", code: "TP", label: "Travaux pratiques" },
  { key: "exam", code: "EXAM", label: "Examen" },
  { key: "projet", code: "PROJET", label: "Projet" },
  { key: "autre", code: "AUTRE", label: "Autres" },
];

export interface WeekBounds {
  monday: Date;
  sunday: Date;
  startMs: number;
  endMs: number;
  days6: Date[];
  days7: Date[];
}

export function getWeekBounds(anchor: Date): WeekBounds {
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

  const days7 = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const days6 = days7.slice(0, 6);
  return {
    monday,
    sunday,
    startMs: monday.getTime(),
    endMs: sunday.getTime(),
    days6,
    days7,
  };
}

export function getInitialDayIndex(): number {
  const day = new Date().getDay();
  if (day === 0) return 6;
  return day - 1;
}

export interface PositionedDayEvent {
  event: ParsedScheduleEvent;
  lane: number;
  totalLanes: number;
}

export function layoutDayEvents(
  dayEvents: ParsedScheduleEvent[]
): PositionedDayEvent[] {
  if (dayEvents.length === 0) return [];
  const sorted = [...dayEvents].sort(
    (a, b) =>
      a.start.getTime() - b.start.getTime() || a.end.getTime() - b.end.getTime()
  );

  const items = sorted.map((ev) => {
    const startMs = ev.start.getTime();
    const endMs = Math.max(ev.end.getTime(), startMs + 30 * 60_000);
    return { ev, startMs, endMs };
  });

  const clusters: (typeof items)[] = [];
  let currentCluster: typeof items = [];
  let clusterEnd = -Infinity;

  for (const item of items) {
    if (currentCluster.length === 0 || item.startMs < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.endMs);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = item.endMs;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const positioned: PositionedDayEvent[] = [];
  for (const cluster of clusters) {
    const laneEndTimes: number[] = [];
    const assigned: { event: ParsedScheduleEvent; lane: number }[] = [];

    for (const item of cluster) {
      let lane = laneEndTimes.findIndex((endMs) => endMs <= item.startMs);
      if (lane === -1) {
        lane = laneEndTimes.length;
        laneEndTimes.push(item.endMs);
      } else {
        laneEndTimes[lane] = item.endMs;
      }
      assigned.push({ event: item.ev, lane });
    }

    const totalLanes = Math.max(1, laneEndTimes.length);
    for (const entry of assigned) {
      positioned.push({ ...entry, totalLanes });
    }
  }

  return positioned;
}
