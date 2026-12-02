import { config } from "../../config/index.ts";
import type { Rfi, RfiRow, RfiComment, RfiCommentRow, RfiCommentAttachment, RfiCommentReference, RfiEvent, RfiEventRow, RfiDistributionMember, RfiDistributionRow } from "./types.ts";

const AWAITING_ANSWER = new Set(["Draft", "Open", "InReview"]);

/** Today as yyyy-mm-dd in the project's timezone, so two viewers never disagree about "late". */
export function localToday(now = new Date(), timeZone = config.timezone): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Whole days an unanswered RFI is past its due date; 0 when it is not overdue. */
export function overdueDays(row: Pick<RfiRow, "status" | "due_date">, today = localToday()): number {
  if (!row.due_date || !AWAITING_ANSWER.has(row.status)) return 0;
  const due = row.due_date.slice(0, 10);
  if (due >= today) return 0;
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${due}T00:00:00Z`)) / 86_400_000);
}

export function toRfi(row: RfiRow, commentCount: number): Rfi {
  const late = overdueDays(row);
  return {
    id: row.id,
    projectId: row.project_id,
    number: row.number,
    subject: row.subject,
      question: row.question,
      questionHtml: row.question_html,
      status: row.status,
    priority: row.priority,
    visibility: row.visibility,
    ballInCourtId: row.ball_in_court_id,
    ballInCourtName: row.ball_in_court_name,
    ballInCourtEmail: row.ball_in_court_email,
    assigneeRole: row.assignee_role,
    dueDate: row.due_date,
      officialResponse: row.official_response,
      officialResponseHtml: row.official_response_html,
    officialRespondedById: row.official_responded_by_id,
    officialRespondedByName: row.official_responded_by_name,
    officialRespondedAt: row.official_responded_at,
    costImpact: row.cost_impact,
    scheduleImpact: row.schedule_impact,
    changeRequestId: row.change_request_id,
    reopenedCount: row.reopened_count,
    createdById: row.created_by_id,
    createdByName: row.created_by_name ?? null,
    isOverdue: late > 0,
    overdueDays: late,
    commentCount,
    responseCount: commentCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseJsonArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function toComment(row: RfiCommentRow): RfiComment {
  return {
    id: row.id,
    rfiId: row.rfi_id,
    authorId: row.author_id,
    authorName: row.author_name,
    body: row.body,
    contentHtml: row.content_html,
    attachments: parseJsonArray<RfiCommentAttachment>(row.attachments),
    references: parseJsonArray<RfiCommentReference>(row.references),
    isProposedResponse: row.is_proposed_response,
    createdAt: row.created_at,
  };
}

export function toEvent(row: RfiEventRow): RfiEvent {
  return {
    id: row.id,
    rfiId: row.rfi_id,
    type: row.type,
    actorId: row.actor_id,
    actorLabel: row.actor_label,
    detail: row.detail,
    createdAt: row.created_at,
  };
}

export function toDistribution(row: RfiDistributionRow): RfiDistributionMember {
  return {
    id: row.id,
    rfiId: row.rfi_id,
    userId: row.user_id,
    email: row.email,
    name: row.name,
    role: row.role,
    external: row.user_id === null,
    tokenConsumedAt: row.token_consumed_at,
    createdAt: row.created_at,
  };
}







