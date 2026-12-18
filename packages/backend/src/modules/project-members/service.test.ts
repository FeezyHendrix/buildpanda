import { test } from "node:test";
import assert from "node:assert/strict";
import { projectMembersService } from "./service.ts";
import type { ProjectMembersRepository } from "./repository.ts";
import type { MemberRow } from "./types.ts";

const PROJECT = { id: "prj_1", name: "Ikoyi Terrace", organization_id: "org_1", owner_id: "u_owner" };
// A Member role: works the schedule and the daily log, plus a company surface that never belongs on a project.
const ROLE = { project: ["view"], participants: ["view"], schedule: ["view", "manage"], dailyLog: ["view", "create"], leads: ["view"] };
const OWNER = { id: "u_owner", name: "Tunde" };

function setup(row: MemberRow | null = { user_id: "u_bola", name: "Bola", email: "bola@example.com", role: "member", grants: null }) {
  const stored: (Record<string, string[]> | null)[] = [];
  const told: string[] = [];
  const repo = {
    project: async () => PROJECT,
    member: async () => row ?? undefined,
    setGrants: async (_p: string, _u: string, grants: Record<string, string[]> | null) => { stored.push(grants); return row ? 1 : 0; },
    remove: async () => (row ? 1 : 0),
  } as unknown as ProjectMembersRepository;
  const service = projectMembersService(repo, {
    invalidateAccess: async () => undefined,
    notifyAdded: async () => undefined,
    rolePermissions: async () => ROLE,
    notifyAccessChanged: async (userId) => { told.push(`changed:${userId}`); },
    notifyRemoved: async (userId) => { told.push(`removed:${userId}`); },
  });
  return { service, stored, told };
}

test("the editor starts from the company role, without company-only areas", async () => {
  const { service } = setup();
  const access = await service.access("prj_1", "u_bola");
  assert.equal(access.grants, null);
  assert.equal(access.rolePermissions.leads, undefined);
  assert.deepEqual(access.rolePermissions.schedule, ["view", "manage"]);
});

test("a narrower set is stored and always keeps what opening the project needs", async () => {
  const { service, stored, told } = setup();
  await service.adjust("prj_1", "u_bola", { dailyLog: ["view"] }, OWNER);
  assert.deepEqual(stored[0], { dailyLog: ["view"], project: ["view"], participants: ["view"] });
  assert.deepEqual(told, ["changed:u_bola"]);
});

test("a set equal to the company role is stored as the role, so role changes still reach them", async () => {
  const { service, stored } = setup();
  await service.adjust("prj_1", "u_bola", { schedule: ["manage", "view"], dailyLog: ["create", "view"] }, OWNER);
  assert.equal(stored[0], null);
});

test("unknown actions are refused and nobody is told about their own change", async () => {
  const { service, told } = setup();
  await assert.rejects(service.adjust("prj_1", "u_bola", { schedule: ["fly"] }, OWNER), /not an action/);
  await service.adjust("prj_1", "u_bola", null, { id: "u_bola", name: "Bola" });
  assert.deepEqual(told, []);
});

test("taking someone off a project tells them, and a missing member is a 404", async () => {
  const { service, told } = setup();
  await service.remove("prj_1", "u_bola", OWNER);
  assert.deepEqual(told, ["removed:u_bola"]);
  const missing = setup(null);
  await assert.rejects(missing.service.access("prj_1", "u_x"), /not found/i);
  await assert.rejects(missing.service.adjust("prj_1", "u_x", null, OWNER), /not found/i);
});
