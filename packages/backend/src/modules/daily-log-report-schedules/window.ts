import type { ReportWindow, ScheduleTiming } from "./types.ts";

const DAY_MS = 86_400_000;

function utc(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

export function addDays(date: string, days: number): string {
  return new Date(utc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 1 is Monday, 7 is Sunday. */
export function isoWeekday(date: string): number {
  const day = new Date(utc(date)).getUTCDay();
  return day === 0 ? 7 : day;
}

export function datesBetween(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d);
  return dates;
}

/** The calendar date and hour on site, so 6pm means 6pm in Lagos, not on the server. */
export function siteNow(now: Date, timeZone: string): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { date: `${part("year")}-${part("month")}-${part("day")}`, hour: Number(part("hour")) };
}

/** From the day after the previous chosen day up to `date`. */
function sinceLastChosenDay(days: number[], date: string): ReportWindow {
  for (let back = 1; back <= 7; back++) {
    if (days.includes(isoWeekday(addDays(date, -back)))) return { from: addDays(date, -back + 1), to: date };
  }
  return { from: date, to: date };
}

function isFortnightWeek(startsOn: string, date: string): boolean {
  const weeks = Math.floor((utc(date) - utc(startsOn)) / (7 * DAY_MS));
  return ((weeks % 2) + 2) % 2 === 0;
}

/** What a scheduled send on `date` covers, or null when the schedule sends nothing that day. */
export function windowOn(timing: ScheduleTiming, date: string): ReportWindow | null {
  const weekday = isoWeekday(date);
  switch (timing.frequency) {
    case "off":
      return null;
    case "daily":
      return timing.siteWeekdays.includes(weekday) ? sinceLastChosenDay(timing.siteWeekdays, date) : null;
    case "custom":
      return timing.sendWeekdays.includes(weekday) ? sinceLastChosenDay(timing.sendWeekdays, date) : null;
    case "weekly":
      return weekday === timing.sendWeekdays[0] ? { from: addDays(date, -6), to: date } : null;
    case "fortnightly":
      return weekday === timing.sendWeekdays[0] && isFortnightWeek(timing.startsOn, date)
        ? { from: addDays(date, -13), to: date }
        : null;
    case "monthly":
      return addDays(date, 1).endsWith("-01") ? { from: `${date.slice(0, 8)}01`, to: date } : null;
  }
}

/** What "Send now" covers: the period that a scheduled send today would cover, up to today. */
export function windowUpTo(timing: ScheduleTiming, date: string): ReportWindow {
  switch (timing.frequency) {
    case "off":
      return { from: date, to: date };
    case "daily":
      return sinceLastChosenDay(timing.siteWeekdays, date);
    case "custom":
      return sinceLastChosenDay(timing.sendWeekdays, date);
    case "weekly":
      return { from: addDays(date, -6), to: date };
    case "fortnightly":
      return { from: addDays(date, -13), to: date };
    case "monthly":
      return { from: `${date.slice(0, 8)}01`, to: date };
  }
}

/** The window due now, once the send hour has passed on site and it was not already sent. */
export function dueWindow(
  timing: ScheduleTiming,
  now: Date,
  timeZone: string,
  lastSentFor: string | null,
): ReportWindow | null {
  const site = siteNow(now, timeZone);
  if (site.hour < timing.sendHour) return null;
  const window = windowOn(timing, site.date);
  if (!window || (lastSentFor && lastSentFor >= window.to)) return null;
  return window;
}
