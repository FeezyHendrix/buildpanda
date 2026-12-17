import type { Knex } from "knex";
import type { AuthorizationRequest } from "../../lib/authorization-request.ts";

export function isCompanyCaller(
    request: Pick<AuthorizationRequest, "requireAuth" | "orgRoles">,
    project: { owner_id: string | null; organization_id: string | null },
  ): boolean {
    const user = request.requireAuth();
    if (project.owner_id === user.id) return true;
    return Boolean(project.organization_id && request.orgRoles.has(project.organization_id));
  }



/**
 * Who is looking, for RFI visibility: null for the company, which sees every
 * RFI; otherwise the outsider's user id. As on Procore and ACC, an internal
 * RFI stays out of the wider project but is always open to the person it is
 * assigned to and to whoever raised it, so they can answer it.
 */
export function rfiViewer(
  request: Pick<AuthorizationRequest, "requireAuth" | "orgRoles">,
  project: { owner_id: string | null; organization_id: string | null },
): string | null {
  return isCompanyCaller(request, project) ? null : request.requireAuth().id;
}

export function outsiderMaySee(row: { visibility: string; ball_in_court_id: string | null; created_by_id: string | null }, outsiderId: string): boolean {
  return row.visibility === "shared" || row.ball_in_court_id === outsiderId || row.created_by_id === outsiderId;
}

/** The same rule as `outsiderMaySee`, for a query over `rfis as r`. */
export function onlyVisibleTo(q: Knex.QueryBuilder, outsiderId: string): Knex.QueryBuilder {
  return q.andWhere((b) => {
    b.where("r.visibility", "shared").orWhere("r.ball_in_court_id", outsiderId).orWhere("r.created_by_id", outsiderId);
  });
}
