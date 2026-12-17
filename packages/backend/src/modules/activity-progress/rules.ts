import type { ProgressReading } from "./types.ts";

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** Share of the planned amount done so far, as a percentage; null when nothing is planned. */
export function percentOfPlan(done: number, planned: number | null): number | null {
  if (!planned || planned <= 0) return null;
  return round1(clamp((done / planned) * 100));
}

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9%.]+/g, " ").trim();

/**
 * A reading stands only on words that are really in the entry: Panda AI quotes
 * them, and a quote that is not there means the reading was invented.
 */
export function quotedFromEntry(evidence: string, entryText: string): boolean {
  const quote = normalise(evidence);
  return quote.length >= 3 && normalise(entryText).includes(quote);
}

/** The percentage a reading sets, or null when it carries nothing usable. */
export function percentFromReading(
  reading: ProgressReading,
  plannedQuantity: number | null,
  quantityBefore: number,
  useStatedPercent: boolean,
): number | null {
  if (useStatedPercent && reading.percentComplete !== null) return round1(clamp(reading.percentComplete));
  if (reading.quantityDone !== null) return percentOfPlan(quantityBefore + reading.quantityDone, plannedQuantity);
  return null;
}
