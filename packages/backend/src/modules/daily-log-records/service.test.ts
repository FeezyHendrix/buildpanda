import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyLogRecordsService } from "./service.ts";
import type { DailyLogRecordsRepository } from "./repository.ts";
import type { EscalationRow } from "./types.ts";

function setup(people: Record<string, { id: string; name: string }[]>, stored: EscalationRow[] = []) {
  const sent: { to: string; title: string; kind: string }[] = [];
  const rows = [...stored];
  const repo = {
    projectName: async () => "Ikoyi Terrace",
    insert: async (_v: unknown[], e: EscalationRow[]) => { rows.push(...e); },
    findEscalation: async (_p: string, id: string) => rows.find((r) => r.id === id),
    resolve: async (id: string, patch: Partial<EscalationRow>) => {
      const row = rows.find((r) => r.id === id && r.status === "open");
      if (!row) return false;
      Object.assign(row, patch, { status: "resolved" });
      return true;
    },
  } as unknown as DailyLogRecordsRepository;
  const service = dailyLogRecordsService(repo, {
    peopleWith: async (_p, _r, action) => people[action] ?? [],
    notifyEscalation: async (to, n) => { sent.push({ to, title: n.title, kind: "escalation" }); },
    notifyResolved: async (to, n) => { sent.push({ to, title: n.title, kind: "resolved" }); },
  });
  return { service, sent, rows };
}

const viewers = [{ id: "u_pm", name: "Ada PM" }, { id: "u_site", name: "Sam Site" }, { id: "u_qs", name: "Qi QS" }];

test("an escalation with no one picked goes to the log managers, never back to its writer", async () => {
  const { service, sent } = setup({ view: viewers, void: [{ id: "u_pm", name: "Ada PM" }, { id: "u_site", name: "Sam Site" }] });
  const prepared = await service.prepare("p1", { escalations: [{ title: "Scaffold not delivered", priority: "urgent" }], visitors: [{ name: "  " }] });
  assert.equal(prepared.visitors.length, 0, "a visitor with no name is dropped");
  await service.saveForEntry({ id: "e1", projectId: "p1", logDate: "2026-12-17" }, { id: "u_site", name: "Sam Site" }, prepared);
  assert.deepEqual(sent.map((s) => s.to), ["u_pm"]);
  assert.match(sent[0]!.title, /^Urgent: Sam Site escalated "Scaffold not delivered" on Ikoyi Terrace/);
});

test("a picked recipient must be able to read the log, and only they are told", async () => {
  const { service, sent } = setup({ view: viewers, void: [{ id: "u_pm", name: "Ada PM" }] });
  await assert.rejects(service.prepare("p1", { escalations: [{ title: "x", escalatedToId: "u_stranger" }] }), /can only go to someone/);
  const prepared = await service.prepare("p1", { escalations: [{ title: "Rates query", escalatedToId: "u_qs" }] });
  const saved = await service.saveForEntry({ id: "e1", projectId: "p1", logDate: "2026-12-17" }, { id: "u_site", name: "Sam Site" }, prepared);
  assert.deepEqual(sent.map((s) => s.to), ["u_qs"]);
  assert.equal(saved.escalations[0]!.escalatedToName, "Qi QS");
});

test("visitor times must be real times", async () => {
  const { service } = setup({ view: viewers });
  await assert.rejects(service.prepare("p1", { visitors: [{ name: "Engineer", timeIn: "9am" }] }), /time such as 09:30/);
  const ok = await service.prepare("p1", { visitors: [{ name: "Engineer", company: "Arup", timeIn: "09:30", timeOut: "11:00" }] });
  assert.equal(ok.visitors[0]!.timeIn, "09:30");
});

test("resolving: the recipient, the writer or a manager may; anyone else may not; the writer is told", async () => {
  const base: EscalationRow = {
    id: "x1", project_id: "p1", entry_id: "e1", log_date: "2026-12-17", title: "Power off", details: null, priority: "normal",
    escalated_to_id: "u_pm", raised_by_id: "u_site", raised_by_name: "Sam Site", status: "open",
    resolution: null, resolved_by_id: null, resolved_by_name: null, resolved_at: null,
  };
  const { service, sent } = setup({ view: viewers }, [base]);
  await assert.rejects(service.resolve("p1", "x1", "done", { id: "u_qs", name: "Qi QS", canManage: false }, "P"), /Only the person/);
  await assert.rejects(service.resolve("p1", "x1", "  ", { id: "u_pm", name: "Ada PM", canManage: false }, "P"), /Say how/);
  await service.resolve("p1", "x1", "Generator hired", { id: "u_pm", name: "Ada PM", canManage: false }, "P");
  assert.deepEqual(sent.map((s) => [s.kind, s.to]), [["resolved", "u_site"]]);
  await assert.rejects(service.resolve("p1", "x1", "again", { id: "u_pm", name: "Ada PM", canManage: true }, "P"), /already resolved/);
});
