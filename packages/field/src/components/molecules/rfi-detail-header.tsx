import { RecordHeader } from "@/components/molecules/record-header";
import { RichContent } from "@/components/rich-text/rich-content";
import { type RfiPriority, type RfiStatus } from "@/api/rfis";
import { Badge, PendingBadge } from "@/components/atoms";
import { formatDate, formatDateTime } from "@/lib/dates";
interface RfiDetailHeaderProps {
    number: number;
    subject: string;
    question: string;
    questionHtml?: string | null;
    status: RfiStatus;
    priority: RfiPriority;
    ballInCourtName: string | null;
    dueDate: string | null;
    costImpact: boolean;
    scheduleImpact: boolean;
    officialResponse: string | null;
    officialResponseHtml?: string | null;
    officialRespondedByName: string | null;
    officialRespondedAt: number | string | null;
    /** True while the official response is still queued on this device. */
    officialResponsePending: boolean;
}
export function RfiDetailHeader({ number, subject, question, questionHtml, status, priority, ballInCourtName, dueDate, costImpact, scheduleImpact, officialResponse, officialResponseHtml, officialRespondedByName, officialRespondedAt, officialResponsePending, }: RfiDetailHeaderProps) {
    const response = officialResponse || officialResponseHtml;
    return (<RecordHeader title={subject} status={status} reference={number > 0 ? `RFI-${number}` : "Not numbered yet"} badges={priority === "High" ? <Badge tone="danger">High priority</Badge> : undefined}>
      <RichContent html={questionHtml} text={question}/>
      {response ? (<div className="-mx-4 flex flex-col gap-1 bg-success-50 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-success-700">Official answer</h3>
            {officialResponsePending ? <PendingBadge /> : null}
          </div>
          <RichContent html={officialResponseHtml} text={officialResponse}/>
          {officialRespondedByName ? <p className="text-sm text-success-700">{officialRespondedByName}{officialRespondedAt ? ` · ${formatDateTime(officialRespondedAt)}` : ""}</p> : null}
        </div>) : null}
      <div className="flex flex-col gap-1 text-sm text-ink-muted">
        {status === "Open" || status === "InReview" || status === "Draft" ? <div>Waiting on <span className="font-medium text-ink">{ballInCourtName || "nobody yet"}</span>{dueDate ? <>, due <span className="font-medium text-ink">{formatDate(dueDate) || dueDate}</span></> : null}</div> : null}
        {costImpact || scheduleImpact ? <div>Affects <span className="font-medium text-ink">{[costImpact ? "cost" : null, scheduleImpact ? "schedule" : null].filter(Boolean).join(" and ")}</span></div> : null}
      </div>
    </RecordHeader>);
}
RfiDetailHeader.displayName = "RfiDetailHeader";
