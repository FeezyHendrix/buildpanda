import assert from "node:assert/strict";
import { test } from "node:test";
import type { DailyLogDay } from "../daily-logs/types.ts";
import { reportDeliveryService } from "./delivery.ts";
import type { ReportScheduleRepository } from "./repository.ts";
import { reportScheduleService } from "./service.ts";
import type { DeliveryRow, ReportBuilders, SaveScheduleInput, ScheduleRow } from "./types.ts";

const PROJECT = { id: "prj_1", name: "Ikoyi Terrace", owner_id: "u_owner", organization_id: "org_1" };

function fakeRepo() {
  let row: ScheduleRow | undefined;
  let lastSentFor: string | null = null;
  const deliveries: Omit<DeliveryRow, "sent_at" | "sent_by_name">[] = [];
  const repo = {
    project: async () => PROJECT,
    byProject: async () => (row ? { ...row, last_sent_for: lastSentFor } : undefined),
    upsert: async (next: ScheduleRow) => {
      row = { ...next, created_at: "", last_sent_for: null, last_sent_at: null } as ScheduleRow;
    },
    people: async () => [
      { id: "u_owner", name: "Tunde", email: "tunde@eko.test", in_workspace: true, on_project: false },
      { id: "u_agent", name: "Segun", email: "segun@eko.test", in_workspace: false, on_project: true },
      { id: "u_eng", name: "Kemi", email: "kemi@eko.test", in_workspace: false, on_project: true },
    ],
    activeSchedules: async () => (row && row.frequency !== "off" ? [{ ...row, last_sent_for: lastSentFor }] : []),
    claim: async (_id: string, to: string) => {
      if (lastSentFor && lastSentFor >= to) return false;
      lastSentFor = to;
      return true;
    },
    insertDelivery: async (d: Omit<DeliveryRow, "sent_at" | "sent_by_name">) => {
      deliveries.push(d);
    },
    recentDeliveries: async () => [],
  };
  return { repo: repo as unknown as ReportScheduleRepository, deliveries };
}

const input = (over: Partial<SaveScheduleInput> = {}): SaveScheduleInput => ({
  frequency: "daily",
  sendWeekdays: [5],
  siteWeekdays: [1, 2, 3, 4, 5, 6],
  sendHour: 18,
  contributorIds: ["u_agent", "u_eng"],
  recipientIds: ["u_owner"],
  externalEmails: [" Director@Client.test "],
  ...over,
});

test("only workspace and project people can be added, and a live schedule needs a receiver", async () => {
  const { repo } = fakeRepo();
  const service = reportScheduleService(repo, { today: () => "2026-12-15" });
  await assert.rejects(service.save("prj_1", input({ recipientIds: ["u_stranger"] }), "u_owner"), /workspace or on this project/);
  await assert.rejects(service.save("prj_1", input({ recipientIds: [], externalEmails: [] }), "u_owner"), /at least one person/);
  await assert.rejects(service.save("prj_1", input({ frequency: "weekly", sendWeekdays: [1, 5] }), "u_owner"), /one day/);
  const view = await service.save("prj_1", input(), "u_owner");
  assert.deepEqual(view.schedule.externalEmails, ["director@client.test"]);
  assert.equal(view.people.length, 3);
});

test("a due report goes once to every receiver and names who missed logging", async () => {
  const { repo, deliveries } = fakeRepo();
  await reportScheduleService(repo, { today: () => "2026-12-15" }).save("prj_1", input(), "u_owner");
  const sent: { to: string; attachments?: unknown[]; html: string }[] = [];
  const day = {
    logDate: "2026-12-15",
    entries: [{ authorId: "u_agent", voided: false }],
  } as unknown as DailyLogDay;
  const builders: ReportBuilders = {
    listDays: async () => [day],
    dailyPdf: async () => ({ content: Buffer.from("pdf"), name: "daily.pdf", mimeType: "application/pdf" }),
    periodDocx: async () => assert.fail("one day is the daily PDF"),
    sendEmail: async (email) => {
      sent.push(email);
    },
  };
  const log = { error: () => undefined, info: () => undefined };
  // 18:30 in Lagos on Tuesday 15 December.
  const delivery = reportDeliveryService(repo, builders, { appUrl: "https://app.test", timeZone: "Africa/Lagos", now: () => new Date("2026-12-15T17:30:00Z"), log });

  assert.deepEqual(await delivery.sweep(), { due: 1, sent: 1 });
  assert.deepEqual(sent.map((s) => s.to).sort(), ["director@client.test", "tunde@eko.test"]);
  assert.equal(sent[0]!.attachments?.length, 1);
  assert.match(sent[0]!.html, /Kemi/);
  assert.doesNotMatch(sent[0]!.html, /Segun<\/strong>/);
  assert.equal(deliveries[0]!.status, "sent");
  assert.deepEqual(deliveries[0]!.missed, [{ userId: "u_eng", name: "Kemi", dates: ["2026-12-15"] }]);

  assert.deepEqual(await delivery.sweep(), { due: 0, sent: 0 });
  assert.equal(sent.length, 2);
});
