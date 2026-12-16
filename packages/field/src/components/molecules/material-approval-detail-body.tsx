import { Section } from "@/components/molecules/list-row";
import { DetailFields } from "@/components/molecules/schedule/detail-fields";
import { CommentList } from "@/components/molecules/comment-list";
import { RecordHeader } from "@/components/molecules/record-header";
import { ContentText, RichContent } from "@/components/rich-text/rich-content";
import { Card } from "@/components/atoms";
import type { LocalMaterialApprovalComment } from "@/db/material-approval-comments-repository";
import type { LocalMaterialApproval } from "@/db/material-approvals-repository";
import { formatDateTime, formatShortDate } from "@/lib/dates";
export function MaterialApprovalDetailBody({ approval, comments, commentsPending, }: {
    approval: LocalMaterialApproval;
    comments: readonly LocalMaterialApprovalComment[];
    commentsPending: boolean;
}) {
    const decided = approval.response || approval.reviewedByName;
    return (<div className="field-stack gap-4">
      <RecordHeader title={approval.title} status={approval.status} pending={approval.isPendingSync}>
        {approval.description || approval.descriptionHtml ? <RichContent html={approval.descriptionHtml} text={approval.description}/> : null}
      </RecordHeader>
      {decided ? (<Section title="Decision">
          <Card className="gap-2 divide-y-0 p-4">
            {approval.response ? <RichContent html={approval.responseHtml} text={approval.response}/> : null}
            {approval.reviewedByName ? <p className="text-sm text-ink-muted">{approval.reviewedByName}{approval.reviewedAt ? ` · ${formatDateTime(approval.reviewedAt)}` : ""}</p> : null}
          </Card>
        </Section>) : null}
      <DetailFields fields={[
            { label: "Material", value: approval.materialName },
            { label: "Quantity", value: `${approval.quantity} ${approval.unit}` },
            { label: "Supplier", value: approval.supplier },
            { label: "Needed by", value: formatShortDate(approval.neededBy) },
            { label: "Reviewer", value: approval.requestedReviewerName },
            ...(approval.phaseName ? [{ label: "Build stage", value: approval.phaseName }] : []),
            ...(approval.activityName ? [{ label: "Activity", value: approval.activityName }] : []),
        ]}/>
      {approval.specification ? <Section title="Specification"><Card className="p-4"><ContentText className="text-base" value={approval.specification}/></Card></Section> : null}
      <Section title="Discussion"><CommentList comments={comments} isPending={commentsPending} emptyText="No comments yet. Yours is saved on this device and uploads when you have signal."/></Section>
    </div>);
}
MaterialApprovalDetailBody.displayName = "MaterialApprovalDetailBody";
