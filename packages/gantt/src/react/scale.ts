import { dayNumber, isoFromDayNumber } from "../engine/calendar.ts";
import type { GanttRow, GanttZoom } from "./types.ts";

type Unit = "day" | "week" | "month" | "quarter" | "year";

interface ZoomConfig {
  /** Pixels for one calendar day. */
  dayWidth: number;
  top: "week" | "month" | "year";
  bottom: "day" | "week" | "month" | "quarter";
}

/** As in Microsoft Project: weeks over weekday letters, months over weeks, years over months. */
export const ZOOMS: Record<Exclude<GanttZoom, "fit">, ZoomConfig> = {
  day: { dayWidth: 30, top: "week", bottom: "day" },
  week: { dayWidth: 13, top: "month", bottom: "week" },
  month: { dayWidth: 4, top: "year", bottom: "month" },
};

/** The whole programme in the width given: months when they have room, quarters when not. */
function fitConfig(days: number, width: number): ZoomConfig {
  const dayWidth = Math.max(0.4, width / Math.max(days, 1));
  return { dayWidth, top: "year", bottom: dayWidth * 30 >= 26 ? "month" : "quarter" };
}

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

function unitStart(day: number, unit: Unit): number {
  const p = parts(day);
  if (unit === "day") return day;
  if (unit === "week") return day - ((p.weekday + 6) % 7); // weeks start on Monday
  if (unit === "month") return monthStart(p.y, p.m);
  if (unit === "quarter") return monthStart(p.y, p.m - (p.m % 3));
  return monthStart(p.y, 0);
}

function nextUnit(day: number, unit: Unit): number {
  const p = parts(day);
  if (unit === "day") return day + 1;
  if (unit === "week") return day + 7;
  if (unit === "month") return monthStart(p.y, p.m + 1);
  if (unit === "quarter") return monthStart(p.y, p.m - (p.m % 3) + 3);
  return monthStart(p.y + 1, 0);
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

function label(day: number, unit: Unit, compact: boolean): string {
  const p = parts(day);
  if (unit === "day") return WEEKDAYS[p.weekday]!;
  if (unit === "week") return compact ? `${p.date} ${MONTHS[p.m]}` : `${p.date} ${MONTHS[p.m]} ${String(p.y).slice(2)}`;
  if (unit === "month") return compact ? MONTHS[p.m]! : `${MONTHS[p.m]} ${p.y}`;
  if (unit === "quarter") return `Q${Math.floor(p.m / 3) + 1}`;
  return String(p.y);
}

const markerDates = (r: GanttRow) => (r.markers ?? []).flatMap((m) => (m.kind === "deadline" ? [m.date] : [m.start, m.finish]));

/**
 * The time axis for these rows: a week of air before the first date and two
 * after the last, cut to whole units. "fit" sizes the days so the whole span
 * fills `fitWidth` pixels.
 */
export function timeScale(rows: readonly GanttRow[], zoom: GanttZoom, today?: string | null, fitWidth = 0): TimeScale {
  const days = rows.flatMap((r) => [r.start, r.finish, r.baselineStart, r.baselineFinish, r.lateFinish, ...markerDates(r)])
    .filter((d): d is string => Boolean(d))
    .map((d) => dayNumber(d));
  if (today) days.push(dayNumber(today));
  const low = days.length > 0 ? Math.min(...days) : dayNumber(new Date());
  const high = days.length > 0 ? Math.max(...days) : low + 30;
  const config = zoom === "fit" ? fitConfig(high - low + 21, Math.max(fitWidth, 200)) : ZOOMS[zoom];
  const first = zoom === "fit" ? low - 7 : unitStart(unitStart(low - 7, config.bottom), config.top === "year" ? "month" : config.bottom);
  let last = zoom === "fit" ? high + 14 : nextUnit(unitStart(high + 14, config.bottom), config.bottom);
  if (zoom !== "fit" && last - first < 60) last = first + 60;
  const total = last - first;

  const ticks = (unit: Unit, compact: boolean): Tick[] => {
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
    bottom: ticks(config.bottom, config.bottom !== "day"),
  };
}
