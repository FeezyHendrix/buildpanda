import type { BadgeTone } from "@/components/atoms";

/** Statuses arrive as code words ("InProgress"); a crew reads them as a phrase. */
export function statusLabel(status: string): string {
    const words = status.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

const TONES: Record<string, BadgeTone> = {
    Completed: "success", Done: "success", Approved: "success", Met: "success", Delivered: "success", Verified: "success", Answered: "success",
    InProgress: "info", Open: "info", Submitted: "info", Ordered: "info", Executed: "success",
    Pending: "warning", Requested: "warning", UnderReview: "warning", InReview: "warning", Resubmit: "warning", PartiallyDelivered: "warning",
    Delayed: "danger", Rejected: "danger", Missed: "danger", Expired: "danger", Cancelled: "danger", Void: "danger",
};

export function statusTone(status: string): BadgeTone {
    return TONES[status] ?? "neutral";
}
