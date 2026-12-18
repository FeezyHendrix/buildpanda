import { dayNumber, isoFromDayNumber } from "../engine/calendar.ts";
import type { GanttRow, GanttZoom } from "./types.ts";

interface ZoomConfig {
  /** Pixels for one calendar day. */
  dayWidth: number;
  top: "month" | "year";
  bottom: "day" | "week" | "month";
}

export const ZOOMS: Record<GanttZoom, ZoomConfig> = {
  day: { dayWidth: 30, top: "month", bottom: "day" },
  week: { dayWidth: 13, top: "month", bottom: "week" },
  month: { dayWidth: 4, top: "year", bottom: "month" },
};

export interface Tick {
  x: number;
  width: number;
  label: string;
}

export interface TimeScale {
  /** Calendar day number of the left edge. */
  first: number;
  days: number;
  dayWidth: number;
  width: number;
  x(date: string): number;
  /** The date under an x position. */
  dateAt(x: number): string;
  top: Tick[];
  bottom: Tick[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const parts = (day: number) => {
  const d = new Date(day * 86_400_000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), date: d.getUTCDate(), weekday: d.getUTCDay() };
};
const monthStart = (y: number, m: number) => Date.UTC(y, m, 1) / 86_400_000;

function unitStart(day: number, unit: "day" | "week" | "month" | "year"): number {
  const p = parts(day);
  if (unit === "day") return day;
  if (unit === "week") return day - ((p.weekday + 6) % 7); // weeks start on Monday
  if (unit === "month") return monthStart(p.y, p.m);
  return monthStart(p.y, 0);
}

function nextUnit(day: number, unit: "day" | "week" | "month" | "year"): number {
  const p = parts(day);
  if (unit === "day") return day + 1;
  if (unit === "week") return day + 7;
  if (unit === "month") return monthStart(p.y, p.m + 1);
  return monthStart(p.y + 1, 0);
}

function label(day: number, unit: "day" | "week" | "month" | "year", compact: boolean): string {
  const p = parts(day);
  if (unit === "day") return String(p.date);
  if (unit === "week") return `${p.date} ${MONTHS[p.m]}`;
  if (unit === "month") return compact ? MONTHS[p.m]! : `${MONTHS[p.m]} ${p.y}`;
  return String(p.y);
}

/** The time axis for these rows: a week of air before the first date and two after the last, cut to whole units. */
export function timeScale(rows: readonly GanttRow[], zoom: GanttZoom, today?: string | null): TimeScale {
  const config = ZOOMS[zoom];
  const days = rows.flatMap((r) => [r.start, r.finish, r.baselineStart, r.baselineFinish, r.lateFinish])
    .filter((d): d is string => Boolean(d))
    .map((d) => dayNumber(d));
  if (today) days.push(dayNumber(today));
  const low = days.length > 0 ? Math.min(...days) : dayNumber(new Date());
  const high = days.length > 0 ? Math.max(...days) : low + 30;
  const first = unitStart(unitStart(low - 7, config.bottom), config.top === "year" ? "month" : config.bottom);
  let last = nextUnit(unitStart(high + 14, config.bottom), config.bottom);
  if (last - first < 60) last = first + 60;
  const total = last - first;

  const ticks = (unit: "day" | "week" | "month" | "year", compact: boolean): Tick[] => {
    const out: Tick[] = [];
    for (let d = unitStart(first, unit); d < last; d = nextUnit(d, unit)) {
      const from = Math.max(d, first);
      const to = Math.min(nextUnit(d, unit), last);
      out.push({ x: (from - first) * config.dayWidth, width: (to - from) * config.dayWidth, label: label(d, unit, compact) });
    }
    return out;
  };

  return {
    first,
    days: total,
    dayWidth: config.dayWidth,
    width: total * config.dayWidth,
    x: (date) => (dayNumber(date) - first) * config.dayWidth,
    dateAt: (x) => isoFromDayNumber(first + Math.floor(x / config.dayWidth)),
    top: ticks(config.top, false),
    bottom: ticks(config.bottom, config.bottom === "month"),
  };
}
