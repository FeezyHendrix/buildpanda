import { canRequestProjectPermission } from "../../lib/authorization.ts";
import type { AuthorizationRequest } from "../../lib/authorization-request.ts";
import type { ProjectRow } from "../projects/types.ts";
export function expenseReaderId(request: AuthorizationRequest, project: Pick<ProjectRow, "id" | "owner_id" | "organization_id">) {
  return canRequestProjectPermission(request, project, "finances", "viewAllExpenses") ? undefined : request.requireAuth().id;
}
