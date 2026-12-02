import { toIso } from "../../lib/dates.ts";
import type { ChangeComment, ChangeCommentRow, ChangeDelay, ChangeDelayRow, ChangeRequest, ChangeRequestRow } from "./types.ts";
import { parseRevisions } from "./transitions.ts";
export function toDelay(row: ChangeDelayRow): ChangeDelay {
  return {
    id: row.id,
    activityId: row.activity_id,
    activityName: row.activity_name,
    reasonCode: row.reason_code,
    daysLost: Number(row.days_lost ?? 0),
    culpability: row.culpability,
    eotClaimable: Boolean(row.eot_claimable),
    startedAt: toIso(row.started_at),
  };
}

export function toChange(
  row: ChangeRequestRow,
  commentCount: number,
  contractId: string | null = null,
  delays: ChangeDelayRow[] = [],
): ChangeRequest {
  return {
    id: row.id,
    projectId: row.project_id,
    attachmentFileIds: row.attachment_file_ids ?? [],
    title: row.title,
    description: row.description,
    descriptionHtml: row.description_html,
    reason: row.reason,
    reasonHtml: row.reason_html,
    status: row.status,
    type: row.type ?? "variation",
    stageId: row.stage_id ?? null,
    rfiId: row.rfi_id ?? null,
    daysAwarded: row.days_awarded === null || row.days_awarded === undefined ? null : Number(row.days_awarded),
    delays: delays.map(toDelay),
    rejectedReason: row.rejected_reason ?? null,
    submittedAt: row.submitted_at ?? null,
    revisions: parseRevisions(row.revisions),
    costImpact: Number(row.cost_impact),
    timeImpactDays: row.time_impact_days,
    currency: row.currency,
    submittedById: row.submitted_by_id,
    createdById: row.submitted_by_id,
    createdByName: row.submitted_by_name ?? null,
    decidedById: row.decided_by_id,
    decidedByName: row.decided_by_name,
    decidedAt: row.decided_at,
    assigneeId: row.assignee_id,
    assigneeName: row.assignee_name,
    estimateId: row.estimate_id ?? null,
    contractId,
    commentCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toComment(row: ChangeCommentRow): ChangeComment {
  return {
    id: row.id,
    changeRequestId: row.change_request_id,
    authorId: row.author_id,
    authorName: row.author_name,
    body: row.body,
    attachmentFileIds: row.attachment_file_ids ?? [], parentId: row.parent_id ?? null,
    createdAt: row.created_at,
  };
}

