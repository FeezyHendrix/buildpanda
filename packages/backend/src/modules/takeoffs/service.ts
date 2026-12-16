import { generateId } from "../../lib/ids.ts";
import { ConflictError, NotFoundError } from "../../lib/errors.ts";
import type { PlansRepository } from "../proposals/plans-repository.ts";
import type { PreconSession } from "../panda-ai/pdf-takeoff/types.ts";
import type { TakeoffsRepository } from "./repository.ts";
import type { UpdateDrawingBody } from "./types.ts";
import type { AddDrawingBody, CreateTakeoffBody, Takeoff, TakeoffFolder, TakeoffListRow, TakeoffRow, TakeoffSummary, UpdateTakeoffBody } from "./types.ts";

// What this module needs from the take-off sessions: read the folder's
// sessions, and move them when the folder is linked to a proposal.
export interface TakeoffSessions {
  listSessionsForTakeoff(orgId: string, takeoffId: string, proposalId: string | null): Promise<PreconSession[]>;
  linkTakeoffToProposal(takeoffId: string, proposalId: string): Promise<unknown>;
  unlinkTakeoffFromProposal(takeoffId: string): Promise<unknown>;
  deleteTakeoffSessions(takeoffId: string): Promise<unknown>;
}

interface Deps {
  repo: TakeoffsRepository;
  // the one drawings store, shared with the proposal's Drawings tab
  plans: PlansRepository;
  sessions: TakeoffSessions;
}

function toTakeoff(r: TakeoffRow): Takeoff {
  return {
    id: r.id,
    title: r.title,
    audience: r.audience,
    lengthUnit: r.length_unit,
    proposalId: r.proposal_id,
    createdBy: r.created_by,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

const toSummary = (r: TakeoffListRow): TakeoffSummary => ({
  ...toTakeoff(r),
  proposalTitle: r.proposal_title,
  drawingCount: Number(r.drawing_count),
  sessionCount: Number(r.session_count),
});

export function takeoffsService({ repo, plans, sessions }: Deps) {
  async function requireRow(id: string, orgId: string): Promise<TakeoffRow> {
    const row = await repo.byId(id, orgId);
    if (!row) throw new NotFoundError("Take-off");
    return row;
  }

  return {
    async list(orgId: string): Promise<TakeoffSummary[]> {
      return (await repo.listByOrg(orgId)).map(toSummary);
    },

    async create(orgId: string, userId: string, body: CreateTakeoffBody): Promise<Takeoff> {
      const audience = body.audience ?? "surveyor";
      const row = await repo.insert({
        id: generateId("tkf"),
        org_id: orgId,
        title: body.title.trim(),
        audience,
        // interior work is drawn and ordered in millimetres
        length_unit: audience === "interiors" ? "mm" : "m",
        proposal_id: null,
        created_by: userId,
      });
      return toTakeoff(row);
    },

    async get(id: string, orgId: string): Promise<Takeoff> {
      return toTakeoff(await requireRow(id, orgId));
    },

    async folder(id: string, orgId: string): Promise<TakeoffFolder> {
      const row = await requireRow(id, orgId);
      const [drawings, folderSessions] = await Promise.all([
        plans.listTakeoffPlans(row.id, row.proposal_id),
        sessions.listSessionsForTakeoff(orgId, row.id, row.proposal_id),
      ]);
      return { takeoff: toTakeoff(row), drawings, sessions: folderSessions };
    },

    async update(id: string, orgId: string, body: UpdateTakeoffBody): Promise<Takeoff> {
      await requireRow(id, orgId);
      return toTakeoff(
        await repo.update(id, {
          ...(body.title !== undefined ? { title: body.title.trim() } : {}),
          ...(body.audience !== undefined ? { audience: body.audience } : {}),
          ...(body.lengthUnit !== undefined ? { length_unit: body.lengthUnit } : {}),
        }),
      );
    },

    // A drawing revision never replaces a file: the same sheet code marks the
    // current revision superseded and links the pair, so a take-off measured
    // on the old revision keeps pointing at what it measured.
    async addDrawing(id: string, orgId: string, userId: string, body: AddDrawingBody): Promise<TakeoffFolder["drawings"]> {
      const row = await requireRow(id, orgId);
      const sheetCode = body.sheetCode?.trim() || null;
      const [previous, existing] = await Promise.all([
        sheetCode ? plans.findCurrentTakeoffPlanBySheetCode(row.id, row.proposal_id, sheetCode) : null,
        plans.listTakeoffPlans(row.id, row.proposal_id),
      ]);
      const planId = generateId("plan");
      await plans.insertPlan({
        id: planId,
        proposalId: row.proposal_id,
        takeoffId: row.id,
        fileId: body.fileId,
        label: body.label?.trim() || null,
        sheetCode,
        discipline: body.discipline ?? null,
        revision: body.revision?.trim() || null,
        uploadedBy: userId,
        sort: existing.length,
      });
      if (previous) await plans.supersedePlan(previous.id, planId);
      await repo.touch(row.id);
      return plans.listTakeoffPlans(row.id, row.proposal_id);
    },

    async updateDrawing(id: string, orgId: string, planId: string, body: UpdateDrawingBody) {
      const row = await requireRow(id, orgId);
      const trimmed = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() || null);
      const updated = await plans.updateTakeoffPlan(planId, row.id, row.proposal_id, {
        label: trimmed(body.label),
        sheetCode: trimmed(body.sheetCode),
        discipline: body.discipline,
        revision: trimmed(body.revision),
      });
      if (updated === 0) throw new NotFoundError("Drawing");
      return plans.listTakeoffPlans(row.id, row.proposal_id);
    },

    // Sessions already measured on the drawing are kept: they are the record.
    async removeDrawing(id: string, orgId: string, planId: string): Promise<void> {
      const row = await requireRow(id, orgId);
      if ((await plans.deleteTakeoffPlan(planId, row.id, row.proposal_id)) === 0) throw new NotFoundError("Drawing");
      await repo.touch(row.id);
    },

    // The drawing a session is about to be measured on must sit in this folder.
    async requireDrawing(id: string, orgId: string, planId: string) {
      const row = await requireRow(id, orgId);
      const plan = (await plans.listTakeoffPlans(row.id, row.proposal_id)).find((p) => p.id === planId);
      if (!plan) throw new NotFoundError("Drawing");
      return { takeoff: toTakeoff(row), plan };
    },

    // Work that starts on a proposal still gets its folder, so the Measure
    // area lists it. Safe to call on every drawing or session created there.
    async ensureForProposal(orgId: string, proposalId: string, title: string, userId: string | null): Promise<string> {
      const existing = await repo.byProposal(proposalId);
      if (existing) return existing.id;
      await repo.insertForProposal({
        id: generateId("tkf"),
        org_id: orgId,
        title,
        audience: "surveyor",
        length_unit: "m",
        proposal_id: proposalId,
        created_by: userId,
      });
      return (await repo.byProposal(proposalId))!.id;
    },

    // Once measurements are in the proposal's estimate the estimate stands on
    // this take-off, so the link stays until those lines are removed.
    async linkProposal(id: string, orgId: string, proposalId: string): Promise<Takeoff> {
      const row = await requireRow(id, orgId);
      if (row.proposal_id === proposalId) return toTakeoff(row);
      if (row.proposal_id) throw new ConflictError("This take-off is already linked to a proposal");
      if (await repo.byProposal(proposalId)) throw new ConflictError("That proposal already has a take-off");
      // one after the other: both run on the caller's transaction, which has one connection
      await plans.movePlansToProposal(row.id, proposalId);
      await sessions.linkTakeoffToProposal(row.id, proposalId);
      return toTakeoff(await repo.update(row.id, { proposal_id: proposalId }));
    },

    // The take-off's own drawings and measurements leave the proposal with it;
    // anything uploaded on the proposal itself stays there.
    async unlinkProposal(id: string, orgId: string): Promise<Takeoff> {
      const row = await requireRow(id, orgId);
      if (!row.proposal_id) return toTakeoff(row);
      if ((await repo.appliedLineCount(row.id)) > 0) {
        throw new ConflictError("The proposal's estimate uses measurements from this take-off. Remove those estimate lines first.");
      }
      await plans.detachPlansFromProposal(row.id);
      await sessions.unlinkTakeoffFromProposal(row.id);
      return toTakeoff(await repo.update(row.id, { proposal_id: null }));
    },

    // A linked take-off holds a proposal's drawings and may hold its estimate's
    // measurements, so it is unlinked first; that step checks the estimate.
    async remove(id: string, orgId: string): Promise<void> {
      const row = await requireRow(id, orgId);
      if (row.proposal_id) throw new ConflictError("This take-off is linked to a proposal. Unlink it first, then delete it.");
      // sessions only lose their folder when it goes, so they are deleted first
      await sessions.deleteTakeoffSessions(row.id);
      await repo.remove(row.id);
    },
  };
}

export type TakeoffsService = ReturnType<typeof takeoffsService>;
