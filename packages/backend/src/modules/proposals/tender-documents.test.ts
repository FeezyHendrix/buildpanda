import assert from "node:assert/strict";
import { test } from "node:test";
import { NEEDS_DB, withApp } from "./tender-routes-fixture.ts";
import type { Basis, ProposalPlan } from "./types.ts";

// The document register against a real database: what is registered once,
// what waits for a decision, the basis a person confirms, and how a replaced
// drawing reaches the attention queue.

test("a document is registered once, a revised sheet waits for a decision, and uploading starts no analysis", { skip: NEEDS_DB }, async () => {
  await withApp(async ({ trx, ids, call, file, newProposal, events }) => {
    const proposal = await newProposal();
    const base = `/proposals/${proposal.id}`;
    const add = (payload: unknown, headers?: Record<string, string>) => call("POST", `${base}/plans`, payload, headers);
    const [revA, sameBytes, revB, another, legacy, foreign] = [await file("aaa"), await file("aaa"), await file("bbb"), await file("ccc"), await file(null), await file("ddd", ids.outsider)];

    const first = await add({
      fileId: revA, sheetCode: "A-101", revision: "A", label: " Ground floor plan ", discipline: "architectural", kind: "drawing",
      issueName: "Tender issue", issueDate: "2026-12-01", designStage: "Stage 4", receivedOn: "2026-12-02", origin: "Architect, by email",
    });
    assert.equal(first.statusCode, 201, first.body);
    const planA = (first.json() as ProposalPlan[])[0]!;
    assert.deepEqual(
      [planA.label, planA.kind, planA.issueName, planA.issueDate, planA.designStage, planA.receivedOn, planA.origin, planA.contentSha256, planA.revisionStatus, planA.supersededByPlanId],
      ["Ground floor plan", "drawing", "Tender issue", "2026-12-01", "Stage 4", "2026-12-02", "Architect, by email", "aaa", "current", null],
    );
    assert.match(planA.uploadedByName ?? "", /^Tunde/);

    // The same bytes again: one notice, nothing added.
    const duplicate = await add({ fileId: sameBytes, sheetCode: "A-101", revision: "A" });
    assert.equal(duplicate.statusCode, 409, duplicate.body);
    assert.deepEqual(duplicate.json(), {
      error: "This file is already in the register.",
      code: "conflict",
      details: { reason: "duplicate_document", existingPlanId: planA.id, existingLabel: "Ground floor plan", existingSheetCode: "A-101", existingRevision: "A", existingFileName: `${revA}.pdf` },
    });
    assert.equal(((await call("GET", `${base}/plans`)).json() as ProposalPlan[]).length, 1);
    assert.equal((await add({ fileId: sameBytes, allowDuplicate: true })).statusCode, 201, "a person may still keep a second copy on purpose");

    // A revised sheet: the server asks, it does not decide.
    const undecided = await add({ fileId: revB, sheetCode: " a-101 ", revision: "B" });
    assert.equal(undecided.statusCode, 409, undecided.body);
    const details = undecided.json().details as Record<string, unknown>;
    assert.deepEqual(
      [details["reason"], details["candidatePlanId"], details["candidateSheetCode"], details["candidateRevision"], details["candidateLabel"], details["candidateFileName"]],
      ["revision_decision_needed", planA.id, "A-101", "A", "Ground floor plan", `${revA}.pdf`],
    );
    assert.ok(!Number.isNaN(Date.parse(String(details["candidateUploadedAt"]))));
    assert.equal(((await call("GET", `${base}/plans`)).json() as ProposalPlan[]).filter((p) => p.revisionStatus === "superseded").length, 0, "nothing was replaced");

    const paired = await add({ fileId: revB, sheetCode: "A-101", revision: "B", replaces: planA.id });
    assert.equal(paired.statusCode, 201, paired.body);
    const afterPair = paired.json() as ProposalPlan[];
    const planB = afterPair.find((p) => p.revision === "B")!;
    assert.deepEqual(afterPair.filter((p) => p.revisionStatus === "superseded").map((p) => [p.id, p.supersededByPlanId]), [[planA.id, planB.id]], "exactly one document was replaced");
    assert.equal(planB.supersedesPlanId, planA.id);

    const separate = await add({ fileId: another, sheetCode: "A-101", revision: "B2", replaces: null });
    assert.equal(separate.statusCode, 201, separate.body);
    assert.deepEqual(
      (separate.json() as ProposalPlan[]).filter((p) => p.sheetCode === "A-101" && p.revisionStatus === "current").map((p) => p.revision).sort(),
      ["B", "B2"],
      "kept as a separate document: both stay current",
    );

    assert.equal((await add({ fileId: legacy, replaces: planA.id })).statusCode, 400, "a document already replaced cannot be replaced again");
    assert.equal((await add({ fileId: legacy, replaces: "plan_nowhere" })).statusCode, 400);
    assert.equal((await add({ fileId: legacy, issueDate: "2026-02-31" })).statusCode, 400, "a date must be a real day");
    assert.equal((await add({ fileId: foreign })).statusCode, 404, "someone else's upload is refused");
    assert.equal((await add({ fileId: legacy }, { "x-deny": "proposals:update" })).statusCode, 403);
    assert.equal((await add({ fileId: legacy }, { "x-other-org": "yes" })).statusCode, 404);
    assert.equal((await add({ fileId: legacy, kind: "specification" })).statusCode, 201, "a file stored before hashing is registered without a duplicate check");

    const edited = await call("PATCH", `${base}/plans/${planB.id}`, { kind: "addendum", designStage: " Stage 5 ", origin: null, issueName: "Addendum 1" });
    assert.equal(edited.statusCode, 200, edited.body);
    const planBAfter = (edited.json() as ProposalPlan[]).find((p) => p.id === planB.id)!;
    assert.deepEqual([planBAfter.kind, planBAfter.designStage, planBAfter.origin, planBAfter.issueName, planBAfter.revision], ["addendum", "Stage 5", null, "Addendum 1", "B"]);
    assert.equal((await call("PATCH", `${base}/plans/${planB.id}`, { kind: null })).statusCode, 400);

    const added = await events(proposal.id, "document_added");
    assert.equal(added.length, 5);
    assert.deepEqual(added.find((e) => (e.metadata as { planId: string }).planId === planA.id)!.metadata, { planId: planA.id, kind: "drawing", sheetCode: "A-101", revision: "A", sha256: "aaa" });
    assert.deepEqual((await events(proposal.id, "document_superseded")).map((e) => e.metadata), [{ planId: planB.id, supersededPlanId: planA.id }]);

    assert.equal(Number((await trx("precon_sessions").where({ proposal_id: proposal.id }).count("* as n"))[0]!["n"]), 0, "registering a document starts no take-off");
    assert.equal(Number((await trx("takeoffs").where({ proposal_id: proposal.id }).count("* as n"))[0]!["n"]), 1, "the drawings still appear as one folder in Measure");
  });
});

test("the document basis is confirmed by a person, frozen, and reported as changed when the set moves", { skip: NEEDS_DB }, async () => {
  await withApp(async ({ trx, ids, call, file, newProposal, events, attention }) => {
    const proposal = await newProposal();
    const base = `/proposals/${proposal.id}`;
    const basis = async () => (await call("GET", `${base}/basis`)).json() as Basis;
    const confirm = (payload?: unknown, headers?: Record<string, string>) => call("POST", `${base}/basis/confirm`, payload, headers);
    assert.equal((await call("POST", `${base}/bid-decision`, { decision: "pursue" })).statusCode, 200);

    assert.deepEqual(await basis(), { state: "none", currentCount: 0, confirmation: null, changes: { added: 0, removed: 0 } });
    const empty = await confirm({});
    assert.equal(empty.statusCode, 400);
    assert.match(empty.json().error, /Add a document/);

    const first = ((await call("POST", `${base}/plans`, { fileId: await file("aaa"), sheetCode: "A-101", revision: "A" })).json() as ProposalPlan[])[0]!;
    assert.deepEqual([(await basis()).state, (await basis()).currentCount], ["none", 1]);
    assert.deepEqual((await attention(proposal.id)).map((i) => [i.key, i.count]), [["basis_unconfirmed", 1], ["start_pricing", null]]);

    assert.equal((await confirm({}, { "x-deny": "proposals:update" })).statusCode, 403);
    assert.equal((await confirm({}, { "x-other-org": "yes" })).statusCode, 404);
    const confirmed = await confirm({ note: " NRM2. External works excluded. " });
    assert.equal(confirmed.statusCode, 200, confirmed.body);
    const dto = confirmed.json() as Basis;
    assert.deepEqual([dto.state, dto.currentCount, dto.changes], ["confirmed", 1, { added: 0, removed: 0 }]);
    assert.deepEqual([dto.confirmation?.confirmedBy, dto.confirmation?.note, dto.confirmation?.documentCount], [ids.actor, "NRM2. External works excluded.", 1]);
    assert.match(dto.confirmation?.confirmedByName ?? "", /^Tunde/);
    assert.equal(((await call("GET", base)).json() as { basis: Basis }).basis.state, "confirmed", "the workspace carries the basis");
    assert.deepEqual((await attention(proposal.id)).map((i) => i.key), ["start_pricing"]);

    // The frozen manifest names each file by its bytes.
    const stored = await trx("precon_basis_confirmations").where({ proposal_id: proposal.id }).first();
    assert.deepEqual(stored.manifest, [{ planId: first.id, fileId: first.fileId, sha256: "aaa", kind: "drawing", sheetCode: "A-101", revision: "A", label: null }]);

    assert.equal((await call("POST", `${base}/plans`, { fileId: await file("bbb"), kind: "specification" })).statusCode, 201);
    assert.deepEqual([(await basis()).state, (await basis()).changes], ["changed", { added: 1, removed: 0 }]);
    assert.deepEqual((await attention(proposal.id)).map((i) => [i.key, i.data]), [["basis_changed", { added: 1, removed: 0 }], ["start_pricing", {}]]);

    assert.equal((await call("POST", `${base}/plans`, { fileId: await file("ccc"), sheetCode: "A-101", revision: "B", replaces: first.id })).statusCode, 201);
    assert.deepEqual((await basis()).changes, { added: 2, removed: 1 }, "the replaced sheet left the set and its revision joined it");

    const again = (await confirm()).json() as Basis;
    assert.deepEqual([again.state, again.confirmation?.documentCount, again.confirmation?.note], ["confirmed", 2, null]);
    assert.deepEqual((await events(proposal.id, "basis_confirmed")).map((e) => (e.metadata as { documentCount: number }).documentCount).sort(), [1, 2]);

    const planB = ((await call("GET", `${base}/plans`)).json() as ProposalPlan[]).find((p) => p.revision === "B")!;
    assert.equal((await call("DELETE", `${base}/plans/${planB.id}`)).statusCode, 204);
    assert.deepEqual([(await basis()).state, (await basis()).changes], ["changed", { added: 0, removed: 1 }], "removing a confirmed document changes the basis");
  });
});

test("a replaced drawing and lines nobody has reviewed reach the queue through the take-off records", { skip: NEEDS_DB }, async () => {
  await withApp(async ({ trx, ids, call, file, newProposal, attention }) => {
    const proposal = await newProposal();
    const base = `/proposals/${proposal.id}`;
    assert.equal((await call("POST", `${base}/bid-decision`, { decision: "pursue" })).statusCode, 200);
    const planA = ((await call("POST", `${base}/plans`, { fileId: await file("aaa"), sheetCode: "A-101", revision: "A", label: "Ground floor plan" })).json() as ProposalPlan[])[0]!;

    // A take-off measured on Rev A: two lines still wait for a person, one is signed off, one was rejected.
    const sessionId = `pcs_${ids.orgId}`;
    const billId = `pbl_${ids.orgId}`;
    await trx("precon_sessions").insert({ id: sessionId, org_id: ids.orgId, proposal_id: proposal.id, plan_id: planA.id, title: "Ground floor", status: "reviewing" });
    await trx("precon_bills").insert({ id: billId, session_id: sessionId, title: "Bill No. 1", sort: 0 });
    await trx("precon_boq_rows").insert(
      (["ai_generated", "needs_review", "verified", "rejected"] as const).map((status, sort) => ({
        id: `${billId}_${sort}`, bill_id: billId, sort, row_type: "item", element_group: "Doors", description: `D0${sort} door sets`, unit: "nr",
        qty_gross: 12, qty: 12, rate: 0, amount: 0, deductions: JSON.stringify([]), status, version: 1, origin: "ai",
      })),
    );
    assert.deepEqual((await attention(proposal.id)).map((i) => [i.key, i.count]), [["basis_unconfirmed", 1], ["unreviewed_quantities", 2], ["start_pricing", null]]);

    assert.equal((await call("POST", `${base}/plans`, { fileId: await file("bbb"), sheetCode: "A-101", revision: "B", replaces: planA.id })).statusCode, 201);
    const stale = (await attention(proposal.id)).find((i) => i.key === "stale_takeoffs");
    assert.deepEqual(stale, {
      key: "stale_takeoffs", severity: "warning", count: 1, blocks: null,
      data: { sheets: [{ sessionId, sheetCode: "A-101", label: "Ground floor plan", fromRevision: "A", toRevision: "B" }] },
    });
  });
});
