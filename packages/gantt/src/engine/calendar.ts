import type { IsoDate, WorkingCalendar } from "./types.ts";

const DAY_MS = 86_400_000;
/** 1900-01-01 was a Monday; every working-day index counts from here. */
const EPOCH_DAY = Date.UTC(1900, 0, 1) / DAY_MS;

/** Days since 1970 for a `yyyy-mm-dd` date (or any date string or Date), in UTC. */
export function dayNumber(value: IsoDate | Date): number {
  const iso = typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
  const ms = Date.parse(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(ms)) throw new RangeError(`Not a date: ${String(value)}`);
  return Math.floor(ms / DAY_MS);
}

export function isoFromDayNumber(day: number): IsoDate {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Turns calendar dates into working-day positions and back. Position n is the
 * n-th working day since 1900, so moving a task by k working days is adding k,
 * and weekends and holidays drop out of every sum.
 */
export interface WorkingTime {
  /** The position of this date; a day off counts as the next working day. */
  index(date: IsoDate): number;
  /** The date of a working-day position. */
  date(index: number): IsoDate;
  isWorkingDay(date: IsoDate): boolean;
  /** Working days in [from, to], both ends counted. */
  count(from: IsoDate, to: IsoDate): number;
}

export function workingTime(calendar: WorkingCalendar): WorkingTime {
  const week = [0, 1, 2, 3, 4, 5, 6].map((d) => calendar.workingDays.includes(d));
  const perWeek = week.filter(Boolean).length;
  // An empty week would never reach any position.
  if (perWeek === 0) throw new RangeError("A working calendar needs at least one working day a week.");
  const holidays = [...new Set((calendar.holidays ?? []).map((h) => dayNumber(h)))]
    .filter((d) => week[weekday(d)])
    .sort((a, b) => a - b);

  /** Working days strictly before `day`. */
  function before(day: number): number {
    const offset = day - EPOCH_DAY;
    const weeks = Math.floor(offset / 7);
    let count = weeks * perWeek;
    for (let d = EPOCH_DAY + weeks * 7; d < day; d++) if (week[weekday(d)]) count++;
    return count - holidaysBefore(day);
  }

  function holidaysBefore(day: number): number {
    let lo = 0;
    let hi = holidays.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (holidays[mid]! < day) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  function isWorking(day: number): boolean {
    return Boolean(week[weekday(day)]) && holidaysBefore(day + 1) === holidaysBefore(day);
  }

  function date(index: number): IsoDate {
    // The first day with `index + 1` working days up to and including it.
    let lo = EPOCH_DAY + Math.floor((index * 7) / perWeek) - 7;
    let hi = lo + 14 + Math.ceil((holidays.length * 7) / perWeek) + 14;
    while (before(hi + 1) < index + 1) hi += 366;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (before(mid + 1) >= index + 1) hi = mid;
      else lo = mid + 1;
    }
    return isoFromDayNumber(lo);
  }

  return {
    index: (value) => before(dayNumber(value)),
    date,
    isWorkingDay: (value) => isWorking(dayNumber(value)),
    count: (from, to) => Math.max(0, before(dayNumber(to) + 1) - before(dayNumber(from))),
  };
}

function weekday(day: number): number {
  // 1970-01-01 was a Thursday (4).
  return (((day + 4) % 7) + 7) % 7;
}
