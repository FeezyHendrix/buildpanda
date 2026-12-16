import type { ApprovalStatus } from "@/api/material-approvals";
import { Badge, Text, type BadgeTone } from "@/components/atoms";
/** Labels and tones mirror the web card so a status reads the same on both clients. */
const STATUS_TONE: Record<ApprovalStatus, BadgeTone> = {
    Pending: "neutral",
    Approved: "success",
    Rejected: "danger",
    Resubmit: "warning",
};
export function MaterialApprovalStatusBadge({ status }: {
    status: ApprovalStatus;
}) {
    const tone = STATUS_TONE[status] ?? STATUS_TONE.Pending;
    return (<Badge tone={tone}>{status}</Badge>);
}
MaterialApprovalStatusBadge.displayName = "MaterialApprovalStatusBadge";
