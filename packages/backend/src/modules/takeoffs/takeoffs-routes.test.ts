import assert from "node:assert/strict";
import { test } from "node:test";
import Fastify from "fastify";
import { ForbiddenError } from "../../lib/errors.ts";
import type { QueueManager } from "../../lib/queue/index.ts";
import { connectTestDatabase, seedEditorFixture } from "../panda-ai/pdf-takeoff/editor-db-fixture.ts";
import { preconRepository } from "../panda-ai/pdf-takeoff/repository.ts";
import { preconService } from "../panda-ai/pdf-takeoff/service.ts";
import { sessionRoutes } from "../panda-ai/pdf-takeoff/session-routes.ts";
import takeoffRoutes from "./routes.ts";

test("a take-off with no proposal: drawings, revisions, measuring by hand, then a proposal link", async () => {
  const db = connectTestDatabase();
  const trx = await db.transaction();
  const app = Fastify();
  try {
    const fixture = await seedEditorFixture(trx, "takeoff-folder");
    const files = ["planA", "planB", "foreign"].map((name) => `${fixture.orgId}_${name}`);
    await trx("uploaded_files").insert(
      files.map((id, i) => ({ id, owner_id: i === 2 ? fixture.otherActor : fixture.actor, file_name: "kitchen.pdf", mime_type: "application/pdf", size_bytes: 20, storage_path: `qa/${id}.pdf` })),
    );
    const jobs: { sessionId: string; sheetsOnly?: boolean }[] = [];
    app.decorate("db", trx);
    app.decorate("queue", { enqueue: async (_q: string, _n: string, data: { sessionId: string }) => { jobs.push(data); } } as unknown as QueueManager);
    app.decorateRequest("requireAuth", () => ({ id: fixture.actor, name: "QA", email: "qa@takeoff.qa.local", emailVerified: true, image: null, role: "user" }));
    // deny one resource:action at a time, or act as another organization
    app.decorateRequest("requireOrgPermission", function (resource: string, action: string) {
      if (this.headers["x-deny"] === `${resource}:${action}`) throw new ForbiddenError("Not allowed");
      return this.headers["x-other-org"] ? "another-org" : fixture.orgId;
    });
    await app.register(takeoffRoutes);
    await app.register(sessionRoutes, { service: preconService(preconRepository(trx)) });
    const call = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown, headers: Record<string, string> = {}) =>
      app.inject({ method, url, ...(payload ? { payload } : {}), headers });

    // create: no proposal anywhere in the request
    const created = await call("POST", "/takeoffs", { title: "Adeyemi kitchen", audience: "interiors" });
    assert.equal(created.statusCode, 201, created.body);
    const takeoff = created.json();
    assert.equal(takeoff.proposalId, null);
    assert.equal(takeoff.lengthUnit, "mm");
    assert.equal((await call("POST", "/takeoffs", { title: "x" }, { "x-deny": "takeoffs:measure" })).statusCode, 403);
    assert.equal((await call("POST", "/takeoffs", { title: "   " })).statusCode, 400);

    // drawings and a revision
    const base = `/takeoffs/${takeoff.id}`;
    assert.equal((await call("POST", `${base}/drawings`, { fileId: files[2] })).statusCode, 404, "someone else's upload is refused");
    assert.equal((await call("POST", `${base}/drawings`, { fileId: files[0], sheetCode: "A-101", revision: "A" })).statusCode, 201);
    const revB = await call("POST", `${base}/drawings`, { fileId: files[1], sheetCode: "A-101", revision: "B" });
    assert.equal(revB.statusCode, 201, revB.body);
    const drawings = revB.json() as { id: string; revision: string; revisionStatus: string; proposalId: string | null; takeoffId: string }[];
    assert.deepEqual(drawings.map((d) => [d.revision, d.revisionStatus]), [["A", "superseded"], ["B", "current"]]);
    assert.ok(drawings.every((d) => d.proposalId === null && d.takeoffId === takeoff.id));
    assert.equal((await call("POST", `${base}/drawings`, { fileId: files[0] }, { "x-other-org": "yes" })).statusCode, 404);
    assert.equal((await call("POST", `${base}/drawings`, { fileId: files[0] }, { "x-deny": "takeoffs:measure" })).statusCode, 403);

    // details can be corrected; another organization cannot touch them
    const patched = await app.inject({ method: "PATCH", url: `${base}/drawings/${drawings[1]!.id}`, payload: { label: " Ground floor " } });
    assert.equal(patched.statusCode, 200, patched.body);
    assert.equal((patched.json() as { id: string; label: string }[]).find((d) => d.id === drawings[1]!.id)!.label, "Ground floor");
    assert.equal((await app.inject({ method: "PATCH", url: `${base}/drawings/${drawings[1]!.id}`, payload: { label: "x" }, headers: { "x-other-org": "yes" } })).statusCode, 404);
    assert.equal((await app.inject({ method: "DELETE", url: `${base}/drawings/${drawings[1]!.id}`, headers: { "x-deny": "takeoffs:measure" } })).statusCode, 403);
    assert.equal((await app.inject({ method: "DELETE", url: `${base}/drawings/nope` })).statusCode, 404);

    // measure the current revision by hand: no engine run, no proposal
    const current = drawings[1]!;
    const measured = await call("POST", "/precon/sessions/from-plan", { takeoffId: takeoff.id, planId: current.id, mode: "manual" });
    assert.equal(measured.statusCode, 202, measured.body);
    const session = measured.json();
    assert.equal(session.proposalId, null);
    assert.equal(session.takeoffId, takeoff.id);
    assert.equal(session.takeoffKind, "manual");
    assert.deepEqual(jobs.map((j) => j.sheetsOnly), [true], "sheets are rendered; the engine does not measure");
    assert.equal((await call("POST", "/precon/sessions/from-plan", { planId: current.id })).statusCode, 400, "an owner is required");
    assert.equal((await call("POST", "/precon/sessions/from-plan", { takeoffId: takeoff.id, planId: "foreign" })).statusCode, 404);
    assert.equal((await call("POST", "/precon/sessions/from-plan", { takeoffId: takeoff.id, planId: current.id }, { "x-other-org": "yes" })).statusCode, 404);

    // the folder and the list
    const folder = (await call("GET", base)).json();
    assert.equal(folder.drawings.length, 2);
    assert.deepEqual(folder.sessions.map((s: { id: string }) => s.id), [session.id]);
    const list = (await call("GET", "/takeoffs")).json() as { id: string; drawingCount: number; sessionCount: number; proposalTitle: string | null }[];
    const row = list.find((t) => t.id === takeoff.id)!;
    assert.deepEqual([row.drawingCount, row.sessionCount, row.proposalTitle], [1, 1, null], "superseded drawings are not counted");
    assert.equal((await call("GET", base, undefined, { "x-other-org": "yes" })).statusCode, 404);
    assert.equal((await call("GET", "/takeoffs", undefined, { "x-deny": "takeoffs:view" })).statusCode, 403);
    assert.deepEqual((await call("GET", "/takeoffs", undefined, { "x-other-org": "yes" })).json(), []);
    assert.equal((await call("PATCH", base, { lengthUnit: "m" })).json().lengthUnit, "m");

    // a direct upload path with no proposal still lands in a folder of its own
    const blank = (await call("POST", "/precon/sessions/blank", { title: "Priced by hand" })).json();
    assert.ok(blank.takeoffId && blank.takeoffId !== takeoff.id);

    // removing a drawing keeps the session measured on it
    const spare = (await call("POST", `${base}/drawings`, { fileId: files[0] })).json() as { id: string }[];
    assert.equal((await app.inject({ method: "DELETE", url: `${base}/drawings/${spare[spare.length - 1]!.id}` })).statusCode, 204);
    assert.equal(((await call("GET", base)).json() as { drawings: unknown[]; sessions: unknown[] }).drawings.length, 2);

    // link to a proposal: both permissions, then everything moves together
    const proposalId = `prop_${fixture.orgId}`;
    await trx("proposals").insert({ id: proposalId, org_id: fixture.orgId, number: 1, title: "Adeyemi fit-out", client_name: "QA" });
    for (const deny of ["takeoffs:apply", "proposals:update"]) {
      assert.equal((await call("POST", `${base}/proposal`, { proposalId }, { "x-deny": deny })).statusCode, 403, deny);
    }
    assert.equal((await call("POST", `${base}/proposal`, { proposalId: "missing" })).statusCode, 404);
    const linked = await call("POST", `${base}/proposal`, { proposalId });
    assert.equal(linked.statusCode, 200, linked.body);
    assert.equal(linked.json().proposalId, proposalId);
    assert.equal(Number((await trx("proposal_plans").where({ proposal_id: proposalId }).count("* as n"))[0]!["n"]), 2);
    assert.equal((await trx("precon_sessions").where({ id: session.id }).first())!.proposal_id, proposalId);
    const after = (await call("GET", "/takeoffs")).json() as { id: string; proposalTitle: string | null }[];
    assert.equal(after.find((t) => t.id === takeoff.id)!.proposalTitle, "Adeyemi fit-out");
    assert.equal((await call("POST", `/takeoffs/${blank.takeoffId}/proposal`, { proposalId })).statusCode, 409, "one folder per proposal");

    // delete: the senior action, own organization, and never while a proposal holds it
    assert.equal((await call("DELETE", `/takeoffs/${blank.takeoffId}`, undefined, { "x-deny": "takeoffs:apply" })).statusCode, 403);
    assert.equal((await call("DELETE", `/takeoffs/${blank.takeoffId}`, undefined, { "x-other-org": "yes" })).statusCode, 404);
    assert.equal((await call("DELETE", base)).statusCode, 409, "linked to a proposal");
    assert.equal((await call("DELETE", `/takeoffs/${blank.takeoffId}`)).statusCode, 204);
    assert.equal(await trx("precon_sessions").where({ id: blank.id }).first(), undefined, "its sessions go with it");
    assert.equal((await call("GET", `/takeoffs/${blank.takeoffId}`)).statusCode, 404);
  } finally {
    await app.close();
    await trx.rollback();
    await db.destroy();
  }
});
