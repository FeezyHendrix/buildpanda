import type { CashFlowPoint } from "./types.ts";
export function daysBetween(fromIso: string, to: Date): number | null {
  const fromMs = Date.parse(fromIso);
  if (Number.isNaN(fromMs)) return null;
  return Math.floor((to.getTime() - fromMs) / 86_400_000);
}

export function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function daysUntil(dueDate: string, today: string): number {
  const due = Date.parse(dueDate);
  const now = Date.parse(today);
  if (Number.isNaN(due) || Number.isNaN(now)) return Number.POSITIVE_INFINITY;
  return Math.floor((due - now) / 86_400_000);
}





export function toCashFlowCurve(
  periods: Array<{ period: string; planned: string; actual: string }>,
): CashFlowPoint[] {
  let cumulativePlanned = 0;
  let cumulativeActual = 0;
  return periods.map((row) => {
    const planned = toNumber(row.planned);
    const actual = toNumber(row.actual);
    cumulativePlanned = round2(cumulativePlanned + planned);
    cumulativeActual = round2(cumulativeActual + actual);
    return {
      period: row.period,
      planned: round2(planned),
      actual: round2(actual),
      cumulativePlanned,
      cumulativeActual,
    };
  });
}

