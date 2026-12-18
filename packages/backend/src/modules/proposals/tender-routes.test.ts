import assert from "node:assert/strict";
import { test } from "node:test";
import { inView } from "./proposal-list-repository.ts";
import { NEEDS_DB, withApp } from "./tender-routes-fixture.ts";
import type { Proposal, ProposalView } from "./types.ts";

// The tender routes against a real database: the bid decision and the pricing
// gate, the tender basis, the estimates list, and the two acts that open a
// tender already pursued. The document register has its own file.

test("a tender is priced only after the decision to pursue it, and the decision is on the record", { skip: NEEDS_DB }, async () => {
  await withApp(async ({ trx, ids, call, newProposal, events, attention }) => {
    const proposal = await newProposal();
    const base = `/proposals/${proposal.id}`;
    assert.deepEqual([proposal.bidDecision, proposal.ownerId, proposal.units, proposal.targetTrades], [null, ids.actor, "metric", []]);
    assert.match(proposal.ownerName ?? "", /^Tunde/);
    assert.deepEqual((await attention(proposal.id)).map((i) => [i.key, i.severity, i.blocks]), [["bid_decision", "blocker", "pricing"]]);

    const unpriced = await call("POST", `${base}/estimates`, {});
    assert.equal(unpriced.statusCode, 400, unpriced.body);
    assert.match(unpriced.json().error, /decision to pursue/);

    const decide = (payload: unknown, headers?: Record<string, string>) => call("POST", `${base}/bid-decision`, payload, headers);
    assert.equal((await decide({ decision: "hold" })).statusCode, 400, "a hold needs a reason");
    assert.equal((await decide({ decision: "hold", reason: "Waiting for drawings" })).statusCode, 400, "a hold needs a review date");
    assert.equal((await decide({ decision: "hold", reason: "Waiting for drawings", reviewOn: "2020-01-01" })).statusCode, 400, "the review date cannot be past");
    assert.equal((await decide({ decision: "decline" })).statusCode, 400, "a decline needs a reason");
    assert.equal((await decide({ decision: "maybe" })).statusCode, 400);
    assert.equal((await decide({ decision: "pursue" }, { "x-deny": "proposals:create" })).statusCode, 403);
    assert.equal((await decide({ decision: "pursue" }, { "x-other-org": "yes" })).statusCode, 404);
    assert.equal((await events(proposal.id, "bid_decision")).length, 0, "a refused decision leaves no record");

    const held = await decide({ decision: "hold", reason: " Waiting for the structural drawings ", reviewOn: "2099-01-15" });
    assert.equal(held.statusCode, 200, held.body);
    const heldDto = held.json() as Proposal;
    assert.deepEqual(
      [heldDto.bidDecision, heldDto.bidDecisionReason, heldDto.bidReviewOn, heldDto.bidDecidedBy, heldDto.status],
      ["hold", "Waiting for the structural drawings", "2099-01-15", ids.actor, "New"],
    );
    assert.match(heldDto.bidDecidedByName ?? "", /^Tunde/);
    assert.ok(heldDto.bidDecidedAt);
    assert.equal((await call("POST", `${base}/estimates`, {})).statusCode, 400, "a held tender is not priced");
    assert.deepEqual((await attention(proposal.id)).map((i) => i.key), [], "nothing is asked of a tender on hold until its review date");

    const pursued = (await decide({ decision: "pursue" })).json() as Proposal;
    assert.deepEqual([pursued.bidDecision, pursued.bidDecisionReason, pursued.bidReviewOn], ["pursue", null, null]);
    assert.equal((await decide({ decision: "pursue" })).statusCode, 200, "saying it again is allowed");
    // One transaction holds this whole test, so its events share a timestamp: they are matched by what they say.
    const trail = await events(proposal.id, "bid_decision");
    assert.equal(trail.length, 2, "and is not a second decision");
    assert.deepEqual(
      trail.map((e) => e.metadata).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
      [
        { decision: "hold", reason: "Waiting for the structural drawings", reviewOn: "2099-01-15", previous: null },
        { decision: "pursue", reason: null, reviewOn: null, previous: "hold" },
      ],
    );
    assert.ok(trail.every((e) => e.actor === ids.actor));
    assert.deepEqual((await attention(proposal.id)).map((i) => i.key), ["start_pricing"]);

    const estimate = await call("POST", `${base}/estimates`, {});
    assert.equal(estimate.statusCode, 201, estimate.body);
    assert.deepEqual((await attention(proposal.id)).map((i) => i.key), [], "an empty draft asks for nothing yet");
    const lines = await call("PUT", `${base}/estimates/${estimate.json().id}/items`, [
      { groupLabel: "Doors", description: "D01 door sets", qty: 12, unit: "nr", unitRate: 236500 },
      { groupLabel: "Doors", description: "Hardware", qty: 12, unit: "nr", unitRate: 0 },
    ]);
    assert.equal(lines.statusCode, 200, lines.body);
    assert.deepEqual(
      (await attention(proposal.id)).map((i) => [i.key, i.severity, i.count, i.blocks, i.data]),
      [["payment_schedule", "blocker", null, "issue", { total: 0 }], ["unpriced_lines", "warning", 1, null, {}]],
    );
    assert.equal((await call("GET", `${base}/attention`, undefined, { "x-deny": "proposals:view" })).statusCode, 403);
    assert.equal((await call("GET", `${base}/attention`, undefined, { "x-other-org": "yes" })).statusCode, 404);

    // Once a revision is with the client the decision is history.
    await trx("proposals").where({ id: proposal.id }).update({ status: "Sent" });
    const late = await decide({ decision: "decline", reason: "Changed our mind" });
    assert.equal(late.statusCode, 400);
    assert.match(late.json().error, /already with the client/);
  });
});

test("the tender basis is edited through one route, validated, and logged by field", { skip: NEEDS_DB }, async () => {
  await withApp(async ({ ids, call, newProposal, events }) => {
    const proposal = await newProposal();
    const base = `/proposals/${proposal.id}`;
    const patch = (payload: unknown, headers?: Record<string, string>) => call("PATCH", base, payload, headers);

    const saved = await patch({
      dueAt: "2027-01-15T15:00:00+01:00", dueTimezone: "Africa/Lagos", contractBasis: "lump_sum", country: "ng", clientContact: " Ms Ada Obi ",
      targetTrades: ["Doors", " Doors ", "Painting"], constraints: "Night work only", title: "Palm Court fit-out",
    });
    assert.equal(saved.statusCode, 200, saved.body);
    const dto = saved.json() as Proposal;
    assert.deepEqual(
      [dto.dueAt, dto.dueTimezone, dto.contractBasis, dto.country, dto.clientContact, dto.targetTrades, dto.constraints, dto.title],
      ["2027-01-15T14:00:00.000Z", "Africa/Lagos", "lump_sum", "NG", "Ms Ada Obi", ["Doors", "Painting"], "Night work only", "Palm Court fit-out"],
    );
    const logged = await events(proposal.id, "tender_updated");
    assert.equal(logged.length, 1);
    assert.deepEqual([...(logged[0]!.metadata as { fields: string[] }).fields].sort(), ["clientContact", "constraints", "contractBasis", "country", "dueAt", "dueTimezone", "targetTrades"]);

    assert.equal((await patch({ dueAt: "2027-01-15T14:00:00Z", country: "NG" })).statusCode, 200);
    assert.equal((await patch({ title: "Palm Court" })).statusCode, 200);
    assert.equal((await events(proposal.id, "tender_updated")).length, 1, "saving the same basis, or another field, is not a basis change");

    assert.equal((await patch({ ownerId: ids.outsider })).statusCode, 400, "the responsible person must belong to the company");
    assert.equal((await patch({ ownerId: null })).json().ownerId, null);
    assert.equal((await patch({ ownerId: ids.actor })).json().ownerId, ids.actor);
    assert.equal((await patch({ dueAt: "next Friday" })).statusCode, 400);
    assert.equal((await patch({ dueTimezone: "Mars/Olympus" })).statusCode, 400);
    assert.equal((await patch({ units: "cubits" })).statusCode, 400);
    assert.equal((await patch({ country: "Nigeria" })).statusCode, 400);
    assert.equal((await patch({ dueAt: null, contractBasis: null })).json().dueAt, null);
    assert.equal((await patch({ constraints: "x" }, { "x-deny": "proposals:update" })).statusCode, 403);
    assert.equal((await patch({ constraints: "x" }, { "x-other-org": "yes" })).statusCode, 404);
    for (const url of [base, "/proposals", `${base}/plans`, `${base}/events`, `${base}/basis`]) {
      assert.equal((await call("GET", url, undefined, { "x-deny": "proposals:view" })).statusCode, 403, `${url} needs the view right`);
    }
  });
});

test("the estimates list filters by where a tender stands, counts each list, searches and orders by what is due", { skip: NEEDS_DB }, async () => {
  await withApp(async ({ trx, call, newProposal }) => {
    const waiting = await newProposal("Ikoyi 100% fit-out");
    const pricing = await newProposal("Lekki terrace");
    const dueSoon = await newProposal("Ajah bungalow");
    const dropped = await newProposal("Magodo duplex");
    const won = await newProposal("Banana Island");
    for (const p of [pricing, dueSoon, won]) assert.equal((await call("POST", `/proposals/${p.id}/bid-decision`, { decision: "pursue" })).statusCode, 200);
    assert.equal((await call("POST", `/proposals/${dropped.id}/bid-decision`, { decision: "decline", reason: "No capacity" })).statusCode, 200);
    assert.equal((await call("PATCH", `/proposals/${dueSoon.id}`, { dueAt: "2027-01-10T12:00:00Z" })).statusCode, 200);
    assert.equal((await call("PATCH", `/proposals/${pricing.id}`, { dueAt: "2027-02-10T12:00:00Z" })).statusCode, 200);
    await trx("proposals").where({ id: won.id }).update({ status: "Accepted" });

    type Row = { id: string; status: Proposal["status"]; bidDecision: Proposal["bidDecision"]; dueAt: string | null; ownerName: string | null };
    type List = { total: number; rows: Row[]; viewCounts: Record<string, number> };
    const list = async (query = "") => (await call("GET", `/proposals${query}`)).json() as List;

    const all = await list();
    assert.equal(all.total, 5);
    assert.deepEqual(all.viewCounts, { all: 5, undecided: 1, active: 2, sent: 0, won: 1, closed: 1 });
    assert.deepEqual(all.rows.slice(0, 2).map((r) => r.id), [dueSoon.id, pricing.id], "what is due soonest comes first");
    assert.match(all.rows[0]!.ownerName ?? "", /^Tunde/);
    assert.equal(all.rows[0]!.dueAt, "2027-01-10T12:00:00.000Z");

    const expected: Record<ProposalView, string[]> = { undecided: [waiting.id], active: [dueSoon.id, pricing.id], sent: [], won: [won.id], closed: [dropped.id] };
    for (const view of Object.keys(expected) as ProposalView[]) {
      const page = await list(`?view=${view}`);
      assert.deepEqual(page.rows.map((r) => r.id).sort(), [...expected[view]].sort(), view);
      assert.equal(page.total, expected[view].length, view);
      assert.ok(page.rows.every((r) => inView(view, r)), `${view}: the SQL and the rule agree`);
      assert.deepEqual(page.viewCounts, all.viewCounts, "the counts do not follow the chosen list");
    }

    const searched = await list("?q=terrace");
    assert.deepEqual([searched.total, searched.rows.map((r) => r.id), searched.viewCounts["all"], searched.viewCounts["active"]], [1, [pricing.id], 1, 1]);
    assert.equal((await list(`?q=${encodeURIComponent("100%")}`)).total, 1, "a typed percent sign is matched as text");
    assert.equal((await list(`?q=${encodeURIComponent("1_0")}`)).total, 0, "an underscore is not a wildcard");
    assert.equal((await list("?status=Accepted")).total, 1);
    assert.equal((await call("GET", "/proposals?view=everything")).statusCode, 400);
    assert.deepEqual((await call("GET", "/proposals", undefined, { "x-other-org": "yes" })).json().rows, []);
  });
});

const NOT_PURSUED = /decision to pursue/;

test("an estimate opened from a template is born pursued, in the same act, and gets its first revision", { skip: NEEDS_DB }, async () => {
  await withApp(async ({ ids, call, newProposal, events }) => {
    const source = await newProposal("Source job");
    assert.equal((await call("POST", `/proposals/${source.id}/bid-decision`, { decision: "pursue" })).statusCode, 200);
    assert.equal((await call("POST", `/proposals/${source.id}/estimates`, {})).statusCode, 201);
    const template = await call("POST", "/proposals/templates", { proposalId: source.id, name: "Fit-out terms" });
    assert.equal(template.statusCode, 201, template.body);

    const started = await call("POST", "/proposals/from-template", { templateId: template.json().id, title: "Palm Court", clientName: "Ada Obi" });
    assert.equal(started.statusCode, 201, started.body);
    const { proposal, estimate } = started.json() as { proposal: Proposal; estimate: { status: string; revisionNo: number } };
    assert.deepEqual([estimate.status, estimate.revisionNo], ["Draft", 1]);
    assert.deepEqual([proposal.bidDecision, proposal.bidDecisionReason, proposal.bidDecidedBy], ["pursue", "Opened from a template.", ids.actor]);
    assert.ok(proposal.bidDecidedAt);
    const trail = await events(proposal.id, "bid_decision");
    assert.deepEqual(trail.map((e) => [e.actor, e.metadata]), [[ids.actor, { decision: "pursue", reason: "Opened from a template.", previous: null, implied: true }]]);

    // The plain way of opening a tender still starts undecided.
    const plain = await newProposal("Plain");
    assert.deepEqual([plain.bidDecision, plain.bidDecidedAt, (await events(plain.id, "bid_decision")).length], [null, null, 0]);
  });
});

test("a proposal opened from a take-off is born pursued; an existing undecided one still has to be decided first", { skip: NEEDS_DB }, async () => {
  await withApp(async ({ trx, ids, call, newProposal, events }) => {
    // Measured first, with no proposal anywhere: creating the proposal from it is deciding to price.
    const blank = await call("POST", "/precon/sessions/blank", { title: "Kitchen fit-out" });
    assert.ok(blank.statusCode < 300, blank.body);
    const session = blank.json() as { id: string; proposalId: string | null };
    assert.equal(session.proposalId, null);
    const applied = await call("POST", `/precon/sessions/${session.id}/apply-to-proposal`);
    assert.equal(applied.statusCode, 201, applied.body);
    const proposalId = (applied.json() as { proposalId: string }).proposalId;
    const opened = ((await call("GET", `/proposals/${proposalId}`)).json() as { proposal: Proposal }).proposal;
    assert.deepEqual([opened.bidDecision, opened.bidDecisionReason, opened.bidDecidedBy], ["pursue", "Opened from a take-off.", ids.actor]);
    assert.deepEqual((await events(proposalId, "bid_decision")).map((e) => e.metadata), [{ decision: "pursue", reason: "Opened from a take-off.", previous: null, implied: true }]);
    assert.equal((await call("POST", `/proposals/${proposalId}/estimates`, {})).statusCode, 201, "and it can be priced at once");

    // A tender that already exists and was never decided: its take-off does not open priced work.
    const undecided = await newProposal("Undecided tender");
    const linked = `pcs_linked_${ids.orgId}`;
    await trx("precon_sessions").insert({ id: linked, org_id: ids.orgId, proposal_id: undecided.id, title: "Ground floor", status: "reviewing" });
    const refused = await call("POST", `/precon/sessions/${linked}/apply-to-proposal`);
    assert.equal(refused.statusCode, 400, refused.body);
    assert.match(refused.json().error, NOT_PURSUED);
    const noEstimate = await call("POST", `/proposals/${undecided.id}/estimates`, {});
    assert.equal(noEstimate.statusCode, 400);
    assert.match(noEstimate.json().error, NOT_PURSUED);
    assert.equal((await events(undecided.id, "bid_decision")).length, 0, "nothing was decided on its behalf");

    assert.equal((await call("POST", `/proposals/${undecided.id}/bid-decision`, { decision: "pursue" })).statusCode, 200);
    assert.equal((await call("POST", `/precon/sessions/${linked}/apply-to-proposal`)).statusCode, 201);
    assert.equal((await call("POST", `/proposals/${undecided.id}/estimates`, {})).statusCode, 201);
  });
});
