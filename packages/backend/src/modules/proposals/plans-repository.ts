import type { Knex } from "knex";
import type { PlanDiscipline, PlanMetadata, ProposalPlan, ProposalPlanRow, UpdateProposalPlanInput } from "./types.ts";

// Drawings on a proposal, with revision control. A drawing revision is never
// deleted by a newer one: the current revision is marked superseded and the
// pair is linked, so take-offs measured on the old revision stay attributed.
export function plansRepository(db: Knex) {
  // A take-off owns the drawings uploaded into it and, once it is linked to a
  // proposal, that proposal's drawings too: one folder, whichever door was used.
  const inTakeoff = (column: (name: string) => string, takeoffId: string, proposalId: string | null) => (q: Knex.QueryBuilder) => {
    q.where(column("takeoff_id"), takeoffId);
    if (proposalId) q.orWhere(column("proposal_id"), proposalId);
  };

  const listPlans = (proposalId: string) => selectPlans((q) => q.where("pp.proposal_id", proposalId));
  const listTakeoffPlans = (takeoffId: string, proposalId: string | null) =>
    selectPlans((q) => q.where(inTakeoff((c) => `pp.${c}`, takeoffId, proposalId)));

  async function selectPlans(scope: (q: Knex.QueryBuilder) => void): Promise<ProposalPlan[]> {
    const rows = await db<ProposalPlanRow>("proposal_plans as pp")
      .modify(scope)
      .leftJoin("uploaded_files as f", "f.id", "pp.file_id")
      .leftJoin("user as up", "up.id", "pp.uploaded_by")
      .orderBy("pp.sort", "asc")
      .orderBy("pp.uploaded_at", "asc")
      .select(
        "pp.id",
        "pp.proposal_id",
        "pp.takeoff_id",
        "pp.file_id",
        "pp.label",
        "pp.sheet_code",
        "pp.discipline",
        "pp.revision",
        "pp.revision_status",
        "pp.supersedes_plan_id",
        "pp.uploaded_by",
        "pp.uploaded_at",
        "pp.sort",
        "pp.kind",
        "pp.issue_name",
        "pp.issue_date",
        "pp.design_stage",
        "pp.received_on",
        "pp.origin",
        "f.file_name as file_name",
        "f.size_bytes as size_bytes",
        "f.mime_type as mime_type",
        "f.content_sha256 as content_sha256",
        "up.name as uploaded_by_name",
        // A subquery, not a join: a sheet replaced twice by mistake must still be one row.
        db.raw("(SELECT nx.id FROM proposal_plans nx WHERE nx.supersedes_plan_id = pp.id ORDER BY nx.uploaded_at DESC LIMIT 1) AS superseded_by_plan_id"),
      );
    return (rows as ProposalPlanRow[]).map((r) => {
      const joined = r as unknown as ProposalPlanRow & {
        file_name: string | null;
        size_bytes: string | number | null;
        mime_type: string | null;
        content_sha256: string | null;
        uploaded_by_name: string | null;
        superseded_by_plan_id: string | null;
      };
      return {
        id: joined.id,
        proposalId: joined.proposal_id ?? null,
        takeoffId: joined.takeoff_id ?? null,
        fileId: joined.file_id,
        fileName: joined.file_name ?? "(missing file)",
        sizeBytes: Number(joined.size_bytes ?? 0),
        mimeType: joined.mime_type ?? "application/octet-stream",
        label: joined.label,
        sheetCode: joined.sheet_code ?? null,
        discipline: joined.discipline ?? null,
        revision: joined.revision ?? null,
        revisionStatus: joined.revision_status ?? "current",
        supersedesPlanId: joined.supersedes_plan_id ?? null,
        supersededByPlanId: joined.superseded_by_plan_id ?? null,
        uploadedBy: joined.uploaded_by,
        uploadedByName: joined.uploaded_by_name ?? null,
        uploadedAt: joined.uploaded_at,
        sort: joined.sort,
        kind: joined.kind ?? "drawing",
        issueName: joined.issue_name ?? null,
        issueDate: joined.issue_date ?? null,
        designStage: joined.design_stage ?? null,
        receivedOn: joined.received_on ?? null,
        origin: joined.origin ?? null,
        contentSha256: joined.content_sha256 ?? null,
      };
    });
  }

  // The current revision of a sheet is the one a revised upload may replace.
  // Sheet numbers are matched as people type them: "a-101 " is "A-101".
  // Never deleted: take-offs measured on it stay valid.
  async function findCurrentPlanBySheetCode(proposalId: string, sheetCode: string): Promise<(ProposalPlanRow & { file_name: string }) | null> {
    const row = await db("proposal_plans as pp")
      .leftJoin("uploaded_files as f", "f.id", "pp.file_id")
      .where({ "pp.proposal_id": proposalId, "pp.revision_status": "current" })
      .whereRaw("lower(btrim(pp.sheet_code)) = ?", [sheetCode.trim().toLowerCase()])
      .orderBy("pp.uploaded_at", "desc")
      .first("pp.*", db.raw("coalesce(f.file_name, '(missing file)') as file_name"));
    return (row as (ProposalPlanRow & { file_name: string }) | undefined) ?? null;
  }

  /** A plan of the proposal whose file holds exactly these bytes; a current one first. */
  async function findPlanByContentHash(proposalId: string, sha256: string): Promise<(ProposalPlanRow & { file_name: string }) | null> {
    const row = await db("proposal_plans as pp")
      .join("uploaded_files as f", "f.id", "pp.file_id")
      .where({ "pp.proposal_id": proposalId, "f.content_sha256": sha256 })
      .orderByRaw("CASE WHEN pp.revision_status = 'current' THEN 0 ELSE 1 END")
      .orderBy("pp.uploaded_at", "desc")
      .first("pp.*", "f.file_name as file_name");
    return (row as (ProposalPlanRow & { file_name: string }) | undefined) ?? null;
  }

  const getProposalPlan = async (planId: string, proposalId: string): Promise<ProposalPlanRow | null> =>
    (await db<ProposalPlanRow>("proposal_plans").where({ id: planId, proposal_id: proposalId }).first()) ?? null;

  const countProposalPlans = async (proposalId: string): Promise<number> =>
    Number((await db("proposal_plans").where({ proposal_id: proposalId }).count<{ count: string }[]>("id as count").first())?.count ?? 0);

  async function findCurrentTakeoffPlanBySheetCode(takeoffId: string, proposalId: string | null, sheetCode: string): Promise<ProposalPlanRow | null> {
    const row = await db<ProposalPlanRow>("proposal_plans")
      .where({ sheet_code: sheetCode, revision_status: "current" })
      .where(inTakeoff((c) => c, takeoffId, proposalId))
      .orderBy("uploaded_at", "desc")
      .first();
    return row ?? null;
  }

  // Linking a take-off to a proposal puts its drawings on that proposal, so
  // the proposal's own tabs list them.
  const movePlansToProposal = (takeoffId: string, proposalId: string) =>
    db<ProposalPlanRow>("proposal_plans").where({ takeoff_id: takeoffId }).update({ proposal_id: proposalId });

  // Unlinking takes the take-off's own drawings back off the proposal.
  const detachPlansFromProposal = (takeoffId: string) =>
    db<ProposalPlanRow>("proposal_plans").where({ takeoff_id: takeoffId }).update({ proposal_id: null });

  async function supersedePlan(planId: string, byPlanId: string): Promise<void> {
    await db<ProposalPlanRow>("proposal_plans").where({ id: planId }).update({ revision_status: "superseded" });
    await db<ProposalPlanRow>("proposal_plans").where({ id: byPlanId }).update({ supersedes_plan_id: planId });
  }

  function planPatch(patch: UpdateProposalPlanInput): Record<string, unknown> {
    const dbPatch: Record<string, unknown> = {};
    if (patch.label !== undefined) dbPatch["label"] = patch.label;
    if (patch.sheetCode !== undefined) dbPatch["sheet_code"] = patch.sheetCode;
    if (patch.discipline !== undefined) dbPatch["discipline"] = patch.discipline;
    if (patch.revision !== undefined) dbPatch["revision"] = patch.revision;
    Object.assign(dbPatch, metadataColumns(patch));
    return dbPatch;
  }

  function metadataColumns(meta: PlanMetadata): Record<string, unknown> {
    const columns: Record<string, unknown> = {};
    if (meta.kind !== undefined) columns["kind"] = meta.kind;
    if (meta.issueName !== undefined) columns["issue_name"] = meta.issueName;
    if (meta.issueDate !== undefined) columns["issue_date"] = meta.issueDate;
    if (meta.designStage !== undefined) columns["design_stage"] = meta.designStage;
    if (meta.receivedOn !== undefined) columns["received_on"] = meta.receivedOn;
    if (meta.origin !== undefined) columns["origin"] = meta.origin;
    return columns;
  }

  async function updatePlan(planId: string, proposalId: string, patch: UpdateProposalPlanInput): Promise<number> {
    const dbPatch = planPatch(patch);
    if (Object.keys(dbPatch).length === 0) return 0;
    return db("proposal_plans").where({ id: planId, proposal_id: proposalId }).update(dbPatch);
  }

  async function updateTakeoffPlan(planId: string, takeoffId: string, proposalId: string | null, patch: UpdateProposalPlanInput): Promise<number> {
    const dbPatch = planPatch(patch);
    if (Object.keys(dbPatch).length === 0) return 0;
    return db("proposal_plans").where({ id: planId }).where(inTakeoff((c) => c, takeoffId, proposalId)).update(dbPatch);
  }

  const deleteTakeoffPlan = (planId: string, takeoffId: string, proposalId: string | null): Promise<number> =>
    db("proposal_plans").where({ id: planId }).where(inTakeoff((c) => c, takeoffId, proposalId)).delete();

  async function insertPlan(data: {
    id: string;
    proposalId: string | null;
    takeoffId?: string | null;
    fileId: string;
    label: string | null;
    sheetCode: string | null;
    discipline: PlanDiscipline | null;
    revision: string | null;
    uploadedBy: string;
    sort: number;
    metadata?: PlanMetadata;
  }): Promise<void> {
    await db("proposal_plans").insert({
      ...metadataColumns(data.metadata ?? {}),
      id: data.id,
      proposal_id: data.proposalId,
      takeoff_id: data.takeoffId ?? null,
      file_id: data.fileId,
      label: data.label,
      sheet_code: data.sheetCode,
      discipline: data.discipline,
      revision: data.revision,
      revision_status: "current",
      supersedes_plan_id: null,
      uploaded_by: data.uploadedBy,
      sort: data.sort,
    });
  }

  async function deletePlan(planId: string, proposalId: string): Promise<number> {
    return db("proposal_plans")
      .where({ id: planId, proposal_id: proposalId })
      .delete();
  }

  // For each plan id, the newest plan at the end of its supersession chain
  // (B supersedes A, C supersedes B → A and B both map to C). One recursive
  // query for the whole batch; plans that are still current are absent.
  async function newestSupersedingPlans(planIds: string[]): Promise<Map<string, { newerPlanId: string; newerRevision: string | null }>> {
    const out = new Map<string, { newerPlanId: string; newerRevision: string | null }>();
    if (!planIds.length) return out;
    const { rows } = await db.raw<{ rows: { root_id: string; id: string; revision: string | null }[] }>(
      `WITH RECURSIVE chain AS (
         SELECT id AS root_id, id, revision, 0 AS depth
         FROM proposal_plans WHERE id = ANY(?)
         UNION ALL
         SELECT chain.root_id, p.id, p.revision, chain.depth + 1
         FROM proposal_plans p JOIN chain ON p.supersedes_plan_id = chain.id
         WHERE chain.depth < 100
       )
       SELECT DISTINCT ON (root_id) root_id, id, revision
       FROM chain WHERE depth > 0
       ORDER BY root_id, depth DESC`,
      [planIds],
    );
    for (const r of rows) out.set(r.root_id, { newerPlanId: r.id, newerRevision: r.revision ?? null });
    return out;
  }

  return {
    listPlans, listTakeoffPlans, updateTakeoffPlan, deleteTakeoffPlan, findCurrentTakeoffPlanBySheetCode, movePlansToProposal, detachPlansFromProposal,
    insertPlan, findCurrentPlanBySheetCode, findPlanByContentHash, getProposalPlan, countProposalPlans, supersedePlan, updatePlan, deletePlan, newestSupersedingPlans,
  };
}

export type PlansRepository = ReturnType<typeof plansRepository>;
