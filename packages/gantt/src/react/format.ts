import { dayNumber } from "../engine/calendar.ts";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Mon 5 Jan 26", the short form the Start and Finish columns use. */
export function shortDate(iso: string): string {
  const d = new Date(dayNumber(iso) * 86_400_000);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
}

export function days(n: number): string {
  return `${n} ${Math.abs(n) === 1 ? "day" : "days"}`;
}
