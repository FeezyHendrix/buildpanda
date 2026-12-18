import { test } from "node:test";
import assert from "node:assert/strict";
import { possibleDelaysService } from "./service.ts";
import type { PossibleDelaysRepository } from "./repository.ts";
import type { PossibleDelayRow } from "./types.ts";

function setup(raise: () => Promise<{ id: string }>) {
  const rows: PossibleDelayRow[] = [];
  const told: string[] = [];
  const repo = {
    entry: async () => ({ id: "e1", project_id: "p1", log_date: "2026-12-17", body_text: "Rain stopped blockwork all afternoon.", author_name: "Sam" }),
    activities: async () => [{ id: "a1", name: "Blockwork", phaseName: null }],
    reasons: async () => [{ code: "WEATHER", name: "Weather", category: "Neutral" }],
    insert: async (list: PossibleDelayRow[]) => {
      const fresh = list.filter((r) => !rows.some((x) => x.entry_id === r.entry_id && x.activity_id === r.activity_id));
      rows.push(...fresh);
      return fresh;
    },
    find: async (_p: string, id: string) => rows.find((r) => r.id === id),
    decide: async (id: string, patch: Partial<PossibleDelayRow>) => {
      const row = rows.find((r) => r.id === id && r.status === "pending");
      if (!row) return false;
      Object.assign(row, patch);
      return true;
    },
    setDelay: async (id: string, delayId: string) => { rows.find((r) => r.id === id)!.delay_id = delayId; },
    reopen: async (id: string) => { Object.assign(rows.find((r) => r.id === id)!, { status: "pending", decided_by_id: null, decided_by_name: null }); },
  } as unknown as PossibleDelaysRepository;
  const service = possibleDelaysService(repo, {
    read: async (text) => [{ activityId: "a1", reasonCode: "WEATHER", summary: "Rain stopped blockwork", evidence: text.slice(0, 20), daysLost: null }],
    notifyManagers: async (_p, n) => { told.push(n.title); },
    raiseDelay: async () => raise(),
  });
  return { service, rows, told };
}

const input = { reasonCode: "WEATHER", startedAt: "2026-12-17T12:00:00.000Z", daysLost: 1 };
const actor = { id: "u_pm", name: "Ada PM" };

test("a reading is saved once and the managers are told once", async () => {
  const { service, rows, told } = setup(async () => ({ id: "delay_1" }));
  assert.deepEqual(await service.detect({ projectId: "p1", entryId: "e1" }), { found: 1 });
  assert.deepEqual(await service.detect({ projectId: "p1", entryId: "e1" }), { found: 0 });
  assert.equal(rows.length, 1);
  assert.deepEqual(told, ["Possible delay on Blockwork"]);
});

test("confirming records the delay once; a second decision is refused", async () => {
  const { service, rows } = setup(async () => ({ id: "delay_1" }));
  await service.detect({ projectId: "p1", entryId: "e1" });
  const id = rows[0]!.id;
  await service.confirm("p1", id, input, actor);
  assert.equal(rows[0]!.status, "confirmed");
  assert.equal(rows[0]!.delay_id, "delay_1");
  await assert.rejects(service.dismiss("p1", id, actor), /already decided/);
});

test("when raising the delay fails, the reading goes back to pending", async () => {
  const { service, rows } = setup(async () => { throw new Error("A delay cannot start in the future"); });
  await service.detect({ projectId: "p1", entryId: "e1" });
  await assert.rejects(service.confirm("p1", rows[0]!.id, input, actor), /future/);
  assert.equal(rows[0]!.status, "pending");
});

test("days lost are kept only when the log's words state days", async () => {
  const { statedDaysLost } = await import("./reader.ts");
  assert.equal(statedDaysLost(1, "Blockwork stopped at 2pm and the masons went home"), null);
  assert.equal(statedDaysLost(1, "rain stopped blockwork all afternoon"), null);
  assert.equal(statedDaysLost(0.5, "lost half a day"), null);
  assert.equal(statedDaysLost(1, "no work all day on the first floor"), 1);
  assert.equal(statedDaysLost(2, "we have lost two days waiting for scaffold"), 2);
  assert.equal(statedDaysLost(3, "3 working days lost to the strike"), 3);
});
