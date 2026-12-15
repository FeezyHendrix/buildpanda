import { ContentText, RichContent } from "@/components/rich-text/rich-content";
import { Badge, Card, PendingBadge, Spinner, Text } from "@/components/atoms";
import type { LocalMaterialApprovalComment } from "@/db/material-approval-comments-repository";
import type { LocalMaterialApproval } from "@/db/material-approvals-repository";
import { formatDateTime, formatShortDate } from "@/lib/dates";
import { MaterialApprovalStatusBadge } from "./material-approval-status";
function Fact({ label, value }: {
    label: string;
    value: string;
}) {
    return (<div className="field-stack min-w-[45%] flex-1">
      <Text weight="semibold" tone="muted" className="text-xs">
        {label}
      </Text>
      <Text weight="medium" className="pt-0.5 text-sm">
        {value}
      </Text>
    </div>);
}
function Section({ title, body }: {
    title: string;
    body: string;
}) {
    return (<div className="field-stack">
      <Text weight="bold" className="pb-1.5 text-base">
        {title}
      </Text>
      <ContentText tone="secondary" className="text-sm" value={body}/>
    </div>);
}
function CommentThread({ comments, isPending, }: {
    comments: readonly LocalMaterialApprovalComment[];
    isPending: boolean;
}) {
    if (isPending) {
        return (<div className="field-stack items-center py-6">
        <Spinner size="md"/>
      </div>);
    }
    if (comments.length === 0) {
        return (<Text tone="secondary" className="px-6 py-4 text-center text-sm">
        No comments yet. Add one below. It is saved on your device and uploads when you have signal.
      </Text>);
    }
    return (<Card>
      {comments.map((comment) => (<div key={comment.id} className="field-stack border-b border-hairline px-4 py-3">
          <div className="field-stack flex-row items-center gap-2">
            <Text weight="semibold" className="flex-1 text-sm" numberOfLines={1}>
              {comment.authorName || "You"}
            </Text>
            {comment.isPendingSync ? (<PendingBadge />) : (<Text tone="muted" className="text-xs">
                {formatDateTime(comment.createdAt)}
              </Text>)}
          </div>
          <ContentText className="pt-1 text-sm" value={comment.body}/>
        </div>))}
    </Card>);
}
export function MaterialApprovalDetailBody({ approval, comments, commentsPending, }: {
    approval: LocalMaterialApproval;
    comments: readonly LocalMaterialApprovalComment[];
    commentsPending: boolean;
}) {
    const neededBy = formatShortDate(approval.neededBy);
    return (<div className="field-stack gap-6">
      <div className="field-stack gap-3">
        <div className="field-stack flex-row flex-wrap items-center gap-2">
          <MaterialApprovalStatusBadge status={approval.status}/>
          {approval.isPendingSync ? <PendingBadge /> : null}
          {approval.requestedReviewerName ? (<Badge tone="info">For {approval.requestedReviewerName}</Badge>) : null}
        </div>

        <Text weight="bold" className="text-lg">
          {approval.title}
        </Text>

        <div className="field-stack flex-row flex-wrap gap-4">
          <Fact label="Material" value={approval.materialName}/>
          <Fact label="Quantity" value={`${approval.quantity} ${approval.unit}`}/>
          {approval.supplier ? <Fact label="Supplier" value={approval.supplier}/> : null}
          {neededBy ? <Fact label="Needed by" value={neededBy}/> : null}
          {approval.phaseName ? <Fact label="Phase" value={approval.phaseName}/> : null}
          {approval.activityName ? <Fact label="Activity" value={approval.activityName}/> : null}
        </div>
      </div>

      {approval.specification ? (<Section title="Specification" body={approval.specification}/>) : null}
      {approval.description || approval.descriptionHtml ? <div className="field-stack gap-2"><Text weight="bold">Notes</Text><RichContent html={approval.descriptionHtml} text={approval.description}/></div> : null}

      {approval.response || approval.reviewedByName ? (<div className="field-stack bg-surface-alt p-3">
          <Text weight="semibold" tone="muted" className="text-xs">
            Decision · {approval.status}
          </Text>
          {approval.response ? (<RichContent html={approval.responseHtml} text={approval.response}/>) : null}
          {approval.reviewedByName ? (<Text tone="muted" className="pt-1 text-xs">
              {approval.reviewedByName}
              {approval.reviewedAt ? ` · ${formatDateTime(approval.reviewedAt)}` : ""}
            </Text>) : null}
        </div>) : null}

      <div className="field-stack">
        <Text weight="bold" className="pb-2 text-base">
          Discussion
        </Text>
        <CommentThread comments={comments} isPending={commentsPending}/>
      </div>
    </div>);
}
MaterialApprovalDetailBody.displayName = "MaterialApprovalDetailBody";
