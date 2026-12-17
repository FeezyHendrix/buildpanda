import assert from "node:assert/strict";
import { test } from "node:test";
import type { DailyLogDay } from "../daily-logs/types.ts";
import { missedLogging } from "./missed.ts";
import type { ScheduleTiming } from "./types.ts";
import { dueWindow, siteNow, windowOn, windowUpTo } from "./window.ts";

const base: ScheduleTiming = { frequency: "daily", sendWeekdays: [5], siteWeekdays: [1, 2, 3, 4, 5, 6], sendHour: 18, startsOn: "2026-12-14" };

// 2026-12-14 is a Monday.
test("daily sends on site days and Monday picks up Sunday", () => {
  assert.deepEqual(windowOn(base, "2026-12-15"), { from: "2026-12-15", to: "2026-12-15" });
  assert.deepEqual(windowOn(base, "2026-12-14"), { from: "2026-12-13", to: "2026-12-14" });
  assert.equal(windowOn(base, "2026-12-20"), null);
});

test("weekly, fortnightly and monthly cover their whole period", () => {
  const weekly = { ...base, frequency: "weekly" as const };
  assert.deepEqual(windowOn(weekly, "2026-12-18"), { from: "2026-12-12", to: "2026-12-18" });
  assert.equal(windowOn(weekly, "2026-12-17"), null);
  const fortnightly = { ...base, frequency: "fortnightly" as const };
  assert.deepEqual(windowOn(fortnightly, "2026-12-18"), { from: "2026-12-05", to: "2026-12-18" });
  assert.equal(windowOn(fortnightly, "2026-12-25"), null);
  assert.ok(windowOn(fortnightly, "2027-01-01"));
  const monthly = { ...base, frequency: "monthly" as const };
  assert.deepEqual(windowOn(monthly, "2026-12-31"), { from: "2026-12-01", to: "2026-12-31" });
  assert.equal(windowOn(monthly, "2026-12-30"), null);
});

test("custom days cover everything since the previous chosen day", () => {
  const custom = { ...base, frequency: "custom" as const, sendWeekdays: [1, 3, 5] };
  assert.deepEqual(windowOn(custom, "2026-12-16"), { from: "2026-12-15", to: "2026-12-16" });
  assert.deepEqual(windowOn(custom, "2026-12-14"), { from: "2026-12-12", to: "2026-12-14" });
  assert.deepEqual(windowUpTo(custom, "2026-12-17"), { from: "2026-12-17", to: "2026-12-17" });
});

test("a report is due after the send hour on site, once", () => {
  // 17:30 UTC is 18:30 in Lagos.
  const at = new Date("2026-12-15T17:30:00Z");
  assert.deepEqual(siteNow(at, "Africa/Lagos"), { date: "2026-12-15", hour: 18 });
  assert.deepEqual(dueWindow(base, at, "Africa/Lagos", null), { from: "2026-12-15", to: "2026-12-15" });
  assert.equal(dueWindow(base, at, "Africa/Lagos", "2026-12-15"), null);
  assert.equal(dueWindow(base, new Date("2026-12-15T16:30:00Z"), "Africa/Lagos", null), null);
});

test("anyone who must log and wrote nothing on a site day is flagged", () => {
  const entry = (authorId: string, voided = false) => ({ authorId, voided }) as DailyLogDay["entries"][number];
  const days = [
    { logDate: "2026-12-14", entries: [entry("u1"), entry("u2", true)] },
    { logDate: "2026-12-15", entries: [entry("u2")] },
  ] as DailyLogDay[];
  const missed = missedLogging(
    [{ userId: "u1", name: "Ada" }, { userId: "u2", name: "Bayo" }],
    days,
    { from: "2026-12-13", to: "2026-12-15" },
    [1, 2, 3, 4, 5, 6],
  );
  assert.deepEqual(missed, [
    { userId: "u1", name: "Ada", dates: ["2026-12-15"] },
    { userId: "u2", name: "Bayo", dates: ["2026-12-14"] },
  ]);
});
