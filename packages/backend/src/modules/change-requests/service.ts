import type { FilesService } from "../files/service.ts";
import { attachmentNames } from "../files/attachments.ts";
import { BadRequestError, NotFoundError } from "../../lib/errors.ts";
import { generateId } from "../../lib/ids.ts";
import type { NotificationsService } from "../notifications/service.ts";
import {
  notifyChangeAssignee,
  notifyChangeDecided,
  type ChangeDecisionStatus,
} from "./change-notifications.ts";
import type { ChangeRequestsRepository, ChangeRequestUpdatePatch } from "./repository.ts";
import { assertClaimable } from "./time-claims.ts";
import { toChange, toComment } from "./mappers.ts";
import type {
  ChangeBudgetLink,
  ChangeComment,
  ChangeDelayRow, ChangeRequestRow,
  ChangeRequest,
  ChangeRequestDetail,
  ChangeRequestListQuery,
  ChangeRequestSummary,
  ChangeStatus,
  CreateChangeRequestInput,
  UpdateChangeRequestInput,
} from "./types.ts";

export type { CreateChangeRequestInput, UpdateChangeRequestInput };

/** The contract records an approved change order is generated into (modules/contracts). */
export interface ChangeOrderContracts {
  ensureForChangeRequest(
    projectId: string,
    source: { id: string; title: string; costImpact: number },
  ): Promise<{ id: string; status: string }>;
  findByChangeRequest(changeRequestId: string): Promise<{ id: string; status: string } | null>;
  idsByChangeRequests(changeRequestIds: string[]): Promise<Map<string, string>>;
}

export interface ChangeRequestsDeps {
  files?: Pick<FilesService, "findRows">;
  notifications?: NotificationsService;
  contracts?: ChangeOrderContracts;
  // An approved change is a variation against the accepted estimate, so the
  // contract sum moves through the finances module, never by editing it here.
  recordVariation?: (
    projectId: string,
    input: { amount: number; description: string; changeRequestId: string },
    actor: { id: string; name: string },
  ) => Promise<void>;
}

export function changeRequestsService(
  repository: ChangeRequestsRepository,
  deps: ChangeRequestsDeps = {},
) {
  async function contractIds(ids: string[]): Promise<Map<string, string>> {
    if (!deps.contracts || ids.length === 0) return new Map();
    return deps.contracts.idsByChangeRequests(ids);
  }

  /** Every claim's delays in one query, grouped by the change that cites them. */
  async function delaysByChange(ids: string[]): Promise<Map<string, ChangeDelayRow[]>> {
    const grouped = new Map<string, ChangeDelayRow[]>();
    if (ids.length === 0) return grouped;
    for (const row of await repository.delaysForChanges(ids)) {
      const list = grouped.get(row.change_request_id);
      if (list) list.push(row);
      else grouped.set(row.change_request_id, [row]);
    }
    return grouped;
  }

  /**
   * A claim may only cite delays that are not the contractor's own risk. The
   * links are replaced wholesale, so the register always reflects what the
   * claim is currently argued from.
   */
  async function setDelays(projectId: string, id: string, delayIds: string[]): Promise<void> {
    await assertClaimable(repository, projectId, delayIds);
    await repository.replaceDelayLinks(id, delayIds);
  }

  // Executed means the change-order contract is in force, so the signed copy
  // must be on file first — the reference product will not execute a CO
  // without its contract.
  async function assertExecutable(changeRequest: ChangeRequestRow): Promise<void> {
    if (changeRequest.status !== "Approved") {
      throw new BadRequestError("Only an approved change request can be executed");
    }
    const contract = deps.contracts ? await deps.contracts.findByChangeRequest(changeRequest.id) : null;
    if (!contract || contract.status !== "Signed") {
      throw new BadRequestError("Sign the change order contract before executing it");
    }
  }

  async function decorateFiles<T extends ChangeRequest>(projectId: string, rows: T[]): Promise<T[]> {
    const names = await attachmentNames(deps.files, projectId, rows.flatMap((row) => row.attachmentFileIds ?? []));
    return rows.map((row) => ({ ...row, attachments: (row.attachmentFileIds ?? []).flatMap((id) => names.get(id) ?? []) }));
  }

  return {
    async list(projectId: string, query: ChangeRequestListQuery): Promise<{ items: ChangeRequest[]; total: number; page: number; pageSize: number }> {
      const page = Math.max(1, query.page ?? 1);
      const pageSize = query.page === undefined ? 1000 : Math.min(100, Math.max(1, query.pageSize ?? 10));
      const { rows, total } = await repository.listByProject(projectId, query, page, pageSize);
      const ids = rows.map((r) => r.id);
      const [counts, contracts, delays] = await Promise.all([repository.commentCounts(ids), contractIds(ids), delaysByChange(ids)]);
      const items = rows.map((r) => toChange(r, counts.get(r.id) ?? 0, contracts.get(r.id) ?? null, delays.get(r.id) ?? []));
      return { items: await decorateFiles(projectId, items), total, page, pageSize };
    },

    async get(projectId: string, id: string): Promise<ChangeRequestDetail> {
      const row = await repository.findById(id);
      if (!row || row.project_id !== projectId) throw new NotFoundError("Change request");
      const [comments, contracts, delays] = await Promise.all([
        repository.listComments(id),
        contractIds([id]),
        delaysByChange([id]),
      ]);
      const names = await attachmentNames(deps.files, projectId, [...row.attachment_file_ids ?? [], ...comments.flatMap((comment) => comment.attachment_file_ids ?? [])]);
      const files = (ids: string[]) => ids.flatMap((id) => names.get(id) ?? []);
      return { ...toChange(row, comments.length, contracts.get(id) ?? null, delays.get(id) ?? []), attachments: files(row.attachment_file_ids ?? []),
        comments: comments.map((comment) => ({ ...toComment(comment), attachments: files(comment.attachment_file_ids ?? []) })) };

    },

    async summary(projectId: string): Promise<ChangeRequestSummary> {
      const rows = await repository.countsByStatus(projectId);
      const count = (status: ChangeStatus): number =>
        Number(rows.find((row) => row.status === status)?.count ?? 0);
      return {
        draft: count("Draft"),
        submitted: count("Submitted"),
        approved: count("Approved"),
        executed: count("Executed"),
        rejected: count("Rejected"),
        grossProfit: null,
      };
    },

    async create(projectId: string, input: CreateChangeRequestInput, userId: string): Promise<ChangeRequest> {
      const delayIds = input.delayIds ?? [];
      // Refused before the record exists, so a claim citing the contractor's
      // own breakdown never reaches the register at all.
      if (delayIds.length > 0) await assertClaimable(repository, projectId, delayIds);
      const row = await repository.create({
        id: generateId("chg"),
        project_id: projectId,
        title: input.title,
        description: input.description ?? null,
        description_html: input.descriptionHtml ?? null,
        reason: input.reason ?? null,
        reason_html: input.reasonHtml ?? null,
        status: "Draft",
        // A change with days and no money only ever asked for time; saying so
        // up front is what keeps the register readable and the claim traceable.
        type: input.type ?? (input.costImpact ? "variation" : input.timeImpactDays ? "eot_only" : "variation"),
        cost_impact: String(input.costImpact ?? 0),
        time_impact_days: input.timeImpactDays ?? 0,
        currency: input.currency ?? "NGN",
        submitted_by_id: userId,
        assignee_id: input.assigneeId ?? null,
        stage_id: input.stageId ?? null,
        rfi_id: input.rfiId ?? null,
        attachment_file_ids: JSON.stringify(input.attachmentFileIds ?? []),
      });
      if (delayIds.length > 0) await repository.replaceDelayLinks(row.id, delayIds);
      notifyChangeAssignee(deps.notifications, row.assignee_id, projectId, row.title, userId);
      const delays = await delaysByChange([row.id]);
      return (await decorateFiles(projectId, [toChange(row, 0, null, delays.get(row.id) ?? [])]))[0]!;
    },

    async update(
      projectId: string,
      id: string,
      input: UpdateChangeRequestInput,
      userId: string,
    ): Promise<ChangeRequest> {
      const existing = await repository.findById(id);
      if (!existing || existing.project_id !== projectId) throw new NotFoundError("Change request");

      if (input.attachmentFileIds && !["Draft", "Rejected"].includes(existing.status)) throw new BadRequestError("Submitted attachment evidence is fixed. Add further evidence in a discussion or a revised draft.");
      const patch: ChangeRequestUpdatePatch = { updated_at: new Date().toISOString() };
      if (input.attachmentFileIds !== undefined) patch.attachment_file_ids = JSON.stringify(input.attachmentFileIds);
      if (input.title !== undefined) patch.title = input.title;
      if (input.description !== undefined) patch.description = input.description;
      if (input.descriptionHtml !== undefined) patch.description_html = input.descriptionHtml;
      if (input.reason !== undefined) patch.reason = input.reason;
      if (input.reasonHtml !== undefined) patch.reason_html = input.reasonHtml;
      if (input.costImpact !== undefined) patch.cost_impact = String(input.costImpact);
      if (input.timeImpactDays !== undefined) patch.time_impact_days = input.timeImpactDays;
      if (input.currency !== undefined) patch.currency = input.currency;
      if (input.type !== undefined) patch.type = input.type;
      if (input.stageId !== undefined) patch.stage_id = input.stageId;
      if (input.rfiId !== undefined) patch.rfi_id = input.rfiId;

      const reassigned =
        input.assigneeId !== undefined && input.assigneeId !== existing.assignee_id;
      if (input.assigneeId !== undefined) patch.assignee_id = input.assigneeId;

      // Editing a decided change must not silently re-price the contract.
      if (existing.status === "Approved" || existing.status === "Executed") {
        if (input.costImpact !== undefined && Number(input.costImpact) !== Number(existing.cost_impact)) {
          throw new BadRequestError(
            "This change is already approved — raise a new change request to alter its value",
          );
        }
      }

      const updated = await repository.update(id, patch);
      if (!updated) throw new NotFoundError("Change request");
      if (input.delayIds !== undefined) await setDelays(projectId, id, input.delayIds);
      if (reassigned) {
        notifyChangeAssignee(deps.notifications, updated.assignee_id, projectId, updated.title, userId);
      }
      const [counts, contracts, delays] = await Promise.all([
        repository.commentCounts([id]),
        contractIds([id]),
        delaysByChange([id]),
      ]);
      return (await decorateFiles(projectId, [toChange(updated, counts.get(id) ?? 0, contracts.get(id) ?? null, delays.get(id) ?? [])]))[0]!;
    },

    /** Called by the actions service once a change is approved. */
    async onApproved(row: ChangeRequestRow, actor: { id: string; name: string }): Promise<void> {
      const costImpact = Number(row.cost_impact);
      if (!row.estimate_id) {
        const estimateId = await repository.projectEstimateId(row.project_id);
        if (estimateId) await repository.update(row.id, { estimate_id: estimateId });
      }
      if (costImpact !== 0 && deps.recordVariation) {
        await deps.recordVariation(
          row.project_id,
          { amount: costImpact, description: `Change request · ${row.title}`, changeRequestId: row.id },
          actor,
        );
      }
      // An approved change becomes a change-order contract (kind change_order)
      // carrying its cost impact; idempotent so re-approving never duplicates it.
      if (deps.contracts) {
        await deps.contracts.ensureForChangeRequest(row.project_id, {
          id: row.id,
          title: row.title,
          costImpact,
        });
      }
    },

    /** Exposed so the actions service can reuse the signed-contract rule. */
    assertExecutable,

    notifyDecided(
      row: ChangeRequestRow,
      status: ChangeDecisionStatus,
      actorId: string,
      reason: string | null = null,
    ): void {
      notifyChangeDecided(
        deps.notifications,
        [row.submitted_by_id, row.assignee_id],
        row.project_id,
        row.title,
        status,
        actorId,
        reason,
      );
    },

    async remove(projectId: string, id: string): Promise<void> {
      const existing = await repository.findById(id);
      if (!existing || existing.project_id !== projectId) throw new NotFoundError("Change request");
      await repository.remove(id);
    },

    async addComment(
      projectId: string,
      id: string,
      body: string,
      author: { id: string; name: string },
      options: { attachmentFileIds?: string[]; parentId?: string | null } = {},
    ): Promise<ChangeComment> {
      const existing = await repository.findById(id);
      if (!existing || existing.project_id !== projectId) throw new NotFoundError("Change request");
      if (options.parentId && !await repository.findComment(id, options.parentId)) throw new BadRequestError("The parent comment belongs to another change order.");
      const row = await repository.addComment({
        id: generateId("chgc"),
        change_request_id: id,
        author_id: author.id,
        author_name: author.name,
        body, attachment_file_ids: options.attachmentFileIds ?? [], parent_id: options.parentId ?? null,
        created_at: new Date().toISOString(),
      });
      const result = toComment(row), names = await attachmentNames(deps.files, projectId, result.attachmentFileIds ?? []);
      return { ...result, attachments: (result.attachmentFileIds ?? []).flatMap((id) => names.get(id) ?? []) };
    },

    async getBudgetLinks(projectId: string, id: string): Promise<ChangeBudgetLink[]> {
      const existing = await repository.findById(id);
      if (!existing || existing.project_id !== projectId) throw new NotFoundError("Change request");
      const rows = await repository.listBudgetLinks(id);
      return rows.map((r) => ({
        budgetCategoryId: r.budget_category_id,
        amount: Number(r.amount),
        committed: r.committed,
      }));
    },

    async setBudgetLinks(
      projectId: string,
      id: string,
      links: ChangeBudgetLink[],
    ): Promise<ChangeBudgetLink[]> {
      const existing = await repository.findById(id);
      if (!existing || existing.project_id !== projectId) throw new NotFoundError("Change request");
      const total = links.reduce((sum, l) => sum + l.amount, 0);
      const costImpact = Number(existing.cost_impact);
      if (total > costImpact + 0.01) {
        throw new BadRequestError(
          "Allocated amount exceeds the change request cost impact",
        );
      }
      await repository.replaceBudgetLinks(
        id,
        links.map((l) => ({
          id: generateId("crbl"),
          change_request_id: id,
          budget_category_id: l.budgetCategoryId,
          amount: String(l.amount),
          committed: l.committed,
        })),
      );
      return this.getBudgetLinks(projectId, id);
    },
  };
}

export type ChangeRequestsService = ReturnType<typeof changeRequestsService>;
