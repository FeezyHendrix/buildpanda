import type { DailyLogDay } from "../daily-logs/types.ts";
import type { MissedLogging, ReportWindow } from "./types.ts";
import { datesBetween, isoWeekday } from "./window.ts";

/**
 * The site days in the window on which each person who must log wrote nothing.
 * A voided entry does not count: the record says it was withdrawn.
 */
export function missedLogging(
  contributors: { userId: string; name: string }[],
  days: DailyLogDay[],
  window: ReportWindow,
  siteWeekdays: number[],
): MissedLogging[] {
  const expected = datesBetween(window.from, window.to).filter((d) => siteWeekdays.includes(isoWeekday(d)));
  const logged = new Set<string>();
  for (const day of days) {
    for (const entry of day.entries) {
      if (!entry.voided && entry.authorId) logged.add(`${entry.authorId}|${day.logDate}`);
    }
  }
  return contributors
    .map((c) => ({ userId: c.userId, name: c.name, dates: expected.filter((d) => !logged.has(`${c.userId}|${d}`)) }))
    .filter((m) => m.dates.length > 0);
}
