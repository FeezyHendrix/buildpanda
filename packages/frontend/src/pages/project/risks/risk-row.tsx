import { ContentText } from "@/components/molecules/rich-content";
import { Badge } from "@/components/atoms/badge";
import { RowActionsMenu } from "@/components/molecules/row-actions-menu";
import { formatShortDate } from "@/lib/formatters";
import { RISK_SEVERITY_META, RISK_STATUS_META } from "@/lib/risk-meta";
import type { RiskFactor, RiskStatus } from "@/lib/project-types";

interface RiskRowProps {
  risk: RiskFactor;
  canManage: boolean;
  activityName: string | null;
  onEdit: (risk: RiskFactor) => void;
  onDelete: (risk: RiskFactor) => void;
  onSetStatus: (risk: RiskFactor, status: RiskStatus) => void;
}

/** The status a risk normally moves to next, offered as a one-click action. */
const NEXT_STATUS: Partial<Record<RiskStatus, { status: RiskStatus; label: string }[]>> = {
  open: [
    { status: "mitigated", label: "Mark mitigated" },
    { status: "occurred", label: "It happened" },
    { status: "closed", label: "Close out" },
  ],
  mitigated: [
    { status: "occurred", label: "It happened" },
    { status: "closed", label: "Close out" },
    { status: "open", label: "Reopen" },
  ],
  occurred: [{ status: "closed", label: "Close out" }],
  closed: [{ status: "open", label: "Reopen" }],
};

function RiskRow({ risk, canManage, activityName, onEdit, onDelete, onSetStatus }: RiskRowProps) {
  const severity = RISK_SEVERITY_META[risk.severity];
  const status = RISK_STATUS_META[risk.status ?? "open"];

  return (
    <article className="px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={severity.tone} size="sm">
              {severity.shape} {severity.label}
            </Badge>
            <Badge tone={status.tone} size="sm">
              {status.label}
            </Badge>
            {activityName ? (
              <Badge tone="accent" size="sm">
                Activity: {activityName}
              </Badge>
            ) : null}
          </div>
          <h3 className="mt-2 text-caption-l font-semibold text-black-500">{risk.title}</h3>
          <p className="mt-1 max-w-[75ch] whitespace-pre-wrap text-caption-l text-grey-450"><ContentText value={risk.description} /></p>
          {risk.mitigation ? (
            <p className="mt-2 max-w-[75ch] bg-surface-alt px-3 py-2 text-caption-l text-grey-800">
              <span className="font-semibold text-black-500">Response: </span>
              <ContentText value={risk.mitigation} />
            </p>
          ) : null}
          <p className="mt-2 text-xs font-medium text-grey-450">
            {risk.ownerName ? `Owner ${risk.ownerName}` : "No owner"}
            {risk.reviewDate ? ` · Review ${formatShortDate(risk.reviewDate)}` : ""}
            {risk.closedAt ? ` · ${status.label} ${formatShortDate(risk.closedAt)}` : ""}
          </p>
        </div>

        {canManage ? (
          <RowActionsMenu
            appearance="house"
            ariaLabel={`Actions for ${risk.title}`}
            items={[
              ...(NEXT_STATUS[risk.status ?? "open"] ?? []).map((action) => ({
                label: action.label,
                onSelect: () => onSetStatus(risk, action.status),
              })),
              { label: "Edit", onSelect: () => onEdit(risk) },
              { label: "Delete", tone: "danger" as const, onSelect: () => onDelete(risk) },
            ]}
          />
        ) : null}
      </div>
    </article>
  );
}

RiskRow.displayName = "RiskRow";

export { RiskRow, type RiskRowProps };
