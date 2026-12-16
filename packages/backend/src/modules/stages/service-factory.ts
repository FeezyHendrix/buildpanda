import { canRequestProjectPermission } from "../../lib/authorization.ts";
import type { AuthorizationRequest, AuthorizedProject } from "../../lib/authorization-request.ts";
import type { Stage } from "./types.ts";

/** Cost figures on a stage are for callers who may view costs. */
export function stageReadData(request: AuthorizationRequest, project: AuthorizedProject, value: Stage | Stage[]): unknown {
  if (Array.isArray(value)) return value.map((stage) => stageReadData(request, project, stage));
  if (canRequestProjectPermission(request, project, "finances", "viewCosts")) return value;
  const { expectedCost, estimatedLaborHours, laborBudget, materialBudget, usedLaborHours, usedMaterialCost, totalCost, ...publicStage } = value;
  return publicStage;
}
