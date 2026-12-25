"use client";

import React, { useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  endOfMonth,
  format,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DAY_LABELS_SHORT, toDateKey } from "./agenda-layout";

export function MiniMonthCalendar({
  anchorDate,
  activeWeekMonday,
  todayKey,
  onPickDate,
}: {
  anchorDate: Date;
  activeWeekMonday: Date;
  todayKey: string;
  onPickDate: (date: Date) => void;
}) {
  const [viewMonth, setViewMonth] = useState<Date>(
    () => new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1)
  );

  const weeks = useMemo(() => {
    const monthStart = startOfMonth(viewMonth);
    const monthEnd = endOfMonth(viewMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const rows: Date[][] = [];
    let cursor = gridStart;
    while (cursor <= monthEnd || rows.length < 5) {
      const row: Date[] = [];
      for (let i = 0; i < 7; i++) {
        row.push(cursor);
        cursor = addDays(cursor, 1);
      }
      rows.push(row);
      if (rows.length >= 6) break;
    }
    return rows;
  }, [viewMonth]);

  const activeMondayKey = toDateKey(activeWeekMonday);
  const monthLabel = format(viewMonth, "MMMM yyyy", { locale: fr });
  const capitalizedMonth =
    monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

  return (
    <div>
      <div className="flex items-center justify-between px-0.5 pb-2">
        <span className="text-[14px] font-semibold text-[var(--text-primary)]">
          {capitalizedMonth}
        </span>
        <div className="flex items-center gap-0.5 text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={() => setViewMonth((m) => addMonths(m, -1))}
            aria-label="Mois précédent"
            className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-[var(--bg-fill)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMonth((m) => addMonths(m, 1))}
            aria-label="Mois suivant"
            className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-[var(--bg-fill)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 pb-1 text-center text-[12px] text-[var(--text-secondary)]">
        {DAY_LABELS_SHORT.map((lbl, i) => (
          <span key={i}>{lbl}</span>
        ))}
      </div>

      <div className="space-y-0.5">
        {weeks.map((week, rIdx) => {
          const isCurrentWeekRow = toDateKey(week[0]) === activeMondayKey;
          return (
            <div
              key={rIdx}
              className={`grid grid-cols-7 rounded-[7px] py-0.5 ${
                isCurrentWeekRow ? "bg-[var(--bg-fill)]" : ""
              }`}
            >
              {week.map((day) => {
                const key = toDateKey(day);
                const isToday = key === todayKey;
                const inMonth = day.getMonth() === viewMonth.getMonth();
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onPickDate(day)}
                    aria-label={format(day, "EEEE d MMMM yyyy", { locale: fr })}
                    aria-current={isToday ? "date" : undefined}
                    className={`mx-auto flex h-[26px] w-[26px] items-center justify-center rounded-full tabular-nums text-[12px] transition-colors cursor-pointer ${
                      isToday
                        ? "bg-[#E70021] font-semibold text-white"
                        : inMonth
                          ? "text-[var(--text-primary)] hover:bg-[var(--bg-fill-strong)]"
                          : "text-[var(--text-tertiary)]"
                    }`}
                  >
                    {day.getDate()}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
