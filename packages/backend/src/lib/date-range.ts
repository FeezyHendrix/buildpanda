import { BadRequestError } from "./errors.ts";
export function requireDateRange(start?: string | null, end?: string | null) {
  for (const day of [start, end]) if (day && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day)) throw new BadRequestError("Use valid calendar dates in YYYY-MM-DD form.");
  if (start && end && end < start) throw new BadRequestError("The target date must be on or after the start date.");
}
