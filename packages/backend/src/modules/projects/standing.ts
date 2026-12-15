import type { ProjectStatus, RiskLevel } from "./types.ts";

/** Points behind plan at which a project stops being "On Track". */
export const AT_RISK_POINTS = 3;
/** Points behind plan at which it is "Delayed". */
export const DELAYED_POINTS = 10;

/**
 * Status follows the programme: how far actual progress sits behind where the
 * stage dates say it should be today. With no dated stages there is no plan to
 * be behind, so the project reads "On Track" until one exists.
 */
export function statusFromVariance(varianceFromPlan: number | null): ProjectStatus {
  if (varianceFromPlan === null) return "On Track";
  if (varianceFromPlan <= -DELAYED_POINTS) return "Delayed";
  if (varianceFromPlan <= -AT_RISK_POINTS) return "At Risk";
  return "On Track";
}

/** Risk follows the register: the worst severity among risks that are still open. */
export function riskFromRegister(risks: { severity: RiskLevel; status?: string | null }[]): RiskLevel {
  const open = risks.filter((r) => (r.status ?? "open") === "open");
  if (open.some((r) => r.severity === "High")) return "High";
  if (open.some((r) => r.severity === "Medium")) return "Medium";
  return "Low";
}
