import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type LightMyRequestResponse } from "fastify";
import knexFactory, { type Knex } from "knex";
import { ForbiddenError } from "../../lib/errors.ts";
import type { QueueManager } from "../../lib/queue/index.ts";
import errorHandler from "../../plugins/error-handler.ts";
import { preconRepository } from "../panda-ai/pdf-takeoff/repository.ts";
import { preconService } from "../panda-ai/pdf-takeoff/service.ts";
import { sessionRoutes } from "../panda-ai/pdf-takeoff/session-routes.ts";
import proposalEstimateRoutes from "./estimate-routes.ts";
import proposalRoutes from "./routes.ts";
import proposalTemplateRoutes from "./templates-routes.ts";
import type { AttentionItem, Proposal, ProposalEvent } from "./types.ts";

// The harness the tender route tests share: the real routes over a real
// database, with the caller's identity and permissions stubbed. Each test runs
// inside one transaction that is rolled back, so nothing is left behind.
// Point TAKEOFF_TEST_DATABASE_URL at a throwaway migrated database.

const TEST_DATABASE_URL = process.env["TAKEOFF_TEST_DATABASE_URL"] ?? "";
export const NEEDS_DB = TEST_DATABASE_URL ? undefined : "requires isolated DB: set TAKEOFF_TEST_DATABASE_URL to a throwaway migrated database";

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
export interface Harness {
  trx: Knex.Transaction;
  ids: { orgId: string; actor: string; outsider: string };
  call(method: Method, url: string, payload?: unknown, headers?: Record<string, string>): Promise<LightMyRequestResponse>;
  /** A stored upload with the given bytes (by hash), owned by the caller unless told otherwise. */
  file(sha256: string | null, owner?: string): Promise<string>;
  newProposal(title?: string): Promise<Proposal>;
  events(proposalId: string, type: string): Promise<ProposalEvent[]>;
  attention(proposalId: string): Promise<AttentionItem[]>;
}

export async function withApp(run: (h: Harness) => Promise<void>): Promise<void> {
  const db = knexFactory({ client: "pg", connection: TEST_DATABASE_URL, pool: { min: 1, max: 4 } });
  const trx = await db.transaction();
  const app = Fastify();
  try {
    const tag = randomUUID().slice(0, 8);
    const ids = { orgId: `org_${tag}`, actor: `usr_${tag}`, outsider: `usr_out_${tag}` };
    await trx("user").insert([
      { id: ids.actor, name: `Tunde ${tag}`, email: `tunde-${tag}@tender.qa.local`, emailVerified: true },
      { id: ids.outsider, name: `Outsider ${tag}`, email: `outsider-${tag}@tender.qa.local`, emailVerified: true },
    ]);
    await trx("organization").insert({ id: ids.orgId, name: `Tender ${tag}`, slug: `tender-${tag}` });
    await trx("member").insert({ id: `mem_${tag}`, organizationId: ids.orgId, userId: ids.actor, role: "owner" });

    app.decorate("db", trx);
    app.decorate("queue", { enqueue: async () => {} } as unknown as QueueManager);
    app.decorateRequest("requireAuth", () => ({ id: ids.actor, name: "Tunde", email: "tunde@tender.qa.local", emailVerified: true, image: null, role: "user" }));
    // deny one resource:action at a time, or act as another organization
    app.decorateRequest("requireOrgPermission", function (resource: string, action: string) {
      if (this.headers["x-deny"] === `${resource}:${action}`) throw new ForbiddenError("Not allowed");
      return this.headers["x-other-org"] ? "another-org" : ids.orgId;
    });
    app.decorateRequest("requireOrgScope", function () {
      return this.headers["x-other-org"] ? "another-org" : ids.orgId;
    });
    await app.register(errorHandler);
    await app.register(proposalTemplateRoutes);
    await app.register(proposalRoutes);
    await app.register(proposalEstimateRoutes);
    await app.register(sessionRoutes, { service: preconService(preconRepository(trx)) });

    const call: Harness["call"] = (method, url, payload, headers = {}) => app.inject({ method, url, ...(payload === undefined ? {} : { payload: payload as object }), headers });
    let fileNo = 0;
    await run({
      trx,
      ids,
      call,
      async file(sha256, owner = ids.actor) {
        const id = `file_${tag}_${fileNo++}`;
        await trx("uploaded_files").insert({ id, owner_id: owner, file_name: `${id}.pdf`, mime_type: "application/pdf", size_bytes: 20, storage_path: `qa/${id}.pdf`, content_sha256: sha256 });
        return id;
      },
      async newProposal(title = "Palm Court") {
        const res = await call("POST", "/proposals", { title, clientName: "Ada Obi" });
        assert.equal(res.statusCode, 201, res.body);
        return res.json();
      },
      async events(proposalId, type) {
        return ((await call("GET", `/proposals/${proposalId}/events`)).json() as ProposalEvent[]).filter((e) => e.type === type);
      },
      async attention(proposalId) {
        const res = await call("GET", `/proposals/${proposalId}/attention`);
        assert.equal(res.statusCode, 200, res.body);
        return (res.json() as { items: AttentionItem[] }).items;
      },
    });
  } finally {
    await app.close();
    await trx.rollback();
    await db.destroy();
  }
}
