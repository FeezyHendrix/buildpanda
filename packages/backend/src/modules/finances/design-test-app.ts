import invoicePaymentsRoutes from "../invoices/payment-routes.ts";
import { QueueManager } from "../../lib/queue/index.ts";
import { types as pgTypes } from "pg";
pgTypes.setTypeParser(1082, (value: string) => value);
import { isSupportedCurrency } from "../../lib/currencies.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import knex, { type Knex } from "knex";
import { assertCanAccessProject, assertProjectPermission } from "../../lib/authorization.ts";
import { NotFoundError, UnauthorizedError } from "../../lib/errors.ts";
import type { AuthUser } from "../../plugins/auth-context.ts";
import errorHandler from "../../plugins/error-handler.ts";
import type { ProjectRow } from "../projects/types.ts";
import { projectsRepository } from "../projects/repository.ts";
import { projectsService } from "../projects/service.ts";
import projectsRoutes from "../projects/routes.ts";
import stageRoutes from "../stages/routes.ts";
import phaseRoutes from "../building-phases/routes.ts";
import financeRoutes from "./routes.ts";
import transactionRoutes from "../transactions/routes.ts";
import purchaseOrderRoutes from "../purchase-orders/routes.ts";
import changeRoutes from "../change-requests/routes.ts";
import contractRoutes from "../contracts/routes.ts";
import invoiceRoutes from "../invoices/routes.ts";
import fileRoutes from "../files/routes.ts";
import { filesRepository } from "../files/repository.ts";
import type { CreateProjectInput } from "../projects/types.ts";

export const databaseUrl = process.env["FINANCE_TEST_DATABASE_URL"];
export const needsDatabase = databaseUrl ? false : "Set FINANCE_TEST_DATABASE_URL to an isolated migrated database.";
export const projectInput: CreateProjectInput = {
  title: "Finance design test", projectType: "build", location: { state: "Lagos", city: "Lagos", ownsLand: true },
  details: { buildingType: "House", currency: "NGN", budgetMin: 100000, budgetMax: 100000, timeline: "6 months", fundingMethod: "self" },
  management: { involvementLevel: "daily", riskOptions: [] },
  startDate: "2026-01-01", endDate: "2026-12-31", phases: [{ name: "Substructure", stages: [{ name: "Foundation", startDate: "2026-01-01", targetDate: "2026-03-01" }] }],
};
export async function buildFinanceTestApp() {
  assert.ok(databaseUrl);
  const connection = knex({ client: "pg", connection: databaseUrl, pool: { min: 0, max: 4 } });
  const db: Knex.Transaction = await connection.transaction();
  const tag = randomUUID().slice(0, 8), userId = `usr_fin_${tag}`, otherId = `usr_other_${tag}`, orgId = `org_fin_${tag}`;
  await db("user").insert([userId, otherId].map((id) => ({ id, name: id, email: `${id}@example.test`, emailVerified: true })));
  await db("organization").insert({ id: orgId, name: tag, slug: tag });
  const projects = projectsService(projectsRepository(db));
  const project = await projects.create(projectInput, null, orgId, userId), other = await projects.create({ ...projectInput, title: "Other project" }, null, orgId, userId);
  await db("project_participants").insert({ id: `pp_${tag}`, project_id: project.id, user_id: userId, email: `${userId}@example.test`, role: "client", status: "active" });
  const grants: Record<string, string[]> = { project: ["view"], stages: ["view", "manage"], finances: ["view", "manage", "approve", "viewCosts", "viewAllExpenses"], "change-requests": ["view", "manage"], comments: ["post"], documents: ["view", "upload"] };
  const state = { userId, grants, activeProject: project.id, signedIn: true };
  const app = Fastify({ logger: false, ajv: { customOptions: { removeAdditional: false }, plugins: [(ajv) => { ajv.addFormat("currency", { type: "string", validate: isSupportedCurrency }); return ajv; }] } });
  let lastError: Error | undefined;
  app.addHook("onError", async (_request, _reply, error) => { lastError = error; });
  app.decorate("db", db);
  app.decorate("queue", new QueueManager(null, app.log));
  await app.register(errorHandler);
  app.addHook("onRequest", async (request) => {
    request.user = state.signedIn ? { id: state.userId, name: state.userId, email: `${state.userId}@example.test`, emailVerified: true, image: null, role: "user" } : null;
    request.orgRoles = new Map(); request.orgPermissions = new Map(); request.projectSectionPermissions = new Map();
    request.projectRoles = new Map([[state.activeProject, "client"]]); request.projectGrants = new Map([[state.activeProject, state.grants]]); request.activeOrganizationId = null;
  });
  app.decorateRequest("requireAuth", function (): AuthUser { if (!this.user) throw new UnauthorizedError(); return this.user; });
  app.decorateRequest("requireProjectAccess", async function (id: string) {
    const row = await db<ProjectRow>("projects").where({ id }).first(); if (!row) throw new NotFoundError("Project");
    assertCanAccessProject({ id, ownerId: row.owner_id, organizationId: row.organization_id }, { ...this, userId: this.requireAuth().id }); return row;
  });
  app.decorateRequest("requireProjectPermission", async function (id: string, resource: string, action: string) {
    const row = await this.requireProjectAccess(id);
    assertProjectPermission({ id, ownerId: row.owner_id, organizationId: row.organization_id }, { userId: this.requireAuth().id, orgRoles: this.orgRoles, projectMemberships: this.projectMemberships, orgPermissions: this.orgPermissions, projectRoles: this.projectRoles, projectGrants: this.projectGrants, projectSectionPermissions: this.projectSectionPermissions }, resource, action); return row;
  });
  try {
  for (const routes of [projectsRoutes, stageRoutes, phaseRoutes, financeRoutes, transactionRoutes, purchaseOrderRoutes, changeRoutes, contractRoutes, invoiceRoutes, invoicePaymentsRoutes, fileRoutes]) await app.register(routes);
  await app.ready();
  } catch (error) { await app.close(); await db.rollback(); await connection.destroy(); throw error; }
  const file = async (overrides: Record<string, unknown> = {}) => filesRepository(db).create({ id: `file_${randomUUID()}`, owner_id: userId, project_id: project.id, file_name: "proof.png", mime_type: "image/png", size_bytes: 50, storage_path: `tests/${tag}`, ...overrides });
  const call = async (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, payload?: object, status = 200) => {
    const response = await app.inject({ method, url: path.startsWith("/") ? path : `/projects/${project.id}/${path}`, ...(payload ? { payload } : {}) });
    assert.equal(response.statusCode, status, `${method} ${path}: ${response.body} ${response.statusCode === 500 ? lastError?.stack : ""}`);
    return response.statusCode === 204 ? null : response.headers["content-type"]?.includes("json") ? response.json() : response.body;
  };
  return { app, db, project, other, state, userId, otherId, orgId, file, call, close: async () => { await app.close(); await db.rollback(); await connection.destroy(); } };
}
export type FinanceFixture = Awaited<ReturnType<typeof buildFinanceTestApp>>;
