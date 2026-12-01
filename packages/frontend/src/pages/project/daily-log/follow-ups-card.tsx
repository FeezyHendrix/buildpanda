import { ArrowRight, X } from "lucide-react";
import { Link } from "react-router-dom";
import type { FollowUpKind, FollowUpSuggestion } from "@/api/daily-logs";
import { useFeatureFlags } from "@/hooks/use-feature-flags";
import type { FeatureFlagKey } from "@/lib/feature-flags";

/** Where each kind of record is kept. The server only sends kinds this person may record. */
const DESTINATION: Record<FollowUpKind, { action: string; slug: string; flag?: FeatureFlagKey }> = {
  delivery: { action: "Record the delivery", slug: "material-log", flag: "commercial.materialsLedger" },
  expense: { action: "Record the expense", slug: "finances/expenses", flag: "commercial.finances" },
  invoice: { action: "Record the invoice", slug: "finances/budget-invoices", flag: "commercial.finances" },
  inspection: { action: "Record the inspection", slug: "inspections", flag: "quality.inspections" },
  rfi: { action: "Raise an RFI", slug: "rfis", flag: "workflow.rfis" },
  risk: { action: "Add to the risk register", slug: "risks" },
};

interface FollowUpsCardProps {
  projectId: string;
  suggestions: FollowUpSuggestion[];
  onDismiss: () => void;
}

/**
 * Shown after a log is saved, when the entry mentions something the project has
 * no record of. It sits in the corner and does not block the page: the log is
 * already saved, and these are reminders.
 */
export function FollowUpsCard({ projectId, suggestions, onDismiss }: FollowUpsCardProps) {
  const { data: flags } = useFeatureFlags();
  // a page that is switched off for this workspace is not offered
  const shown = suggestions.filter((s) => {
    const flag = DESTINATION[s.kind]?.flag;
    return DESTINATION[s.kind] && (!flag || (flags?.flags.find((f) => f.key === flag)?.enabled ?? false));
  });
  if (shown.length === 0) return null;

  return (
    <aside
      role="status"
      aria-label="Not recorded yet"
      className="follow-ups-card fixed bottom-20 right-6 z-40 w-[min(380px,calc(100vw-2rem))] border border-[#EBEBEB] bg-white shadow-[0_12px_32px_-12px_rgba(17,24,39,0.25)]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[#EEEEEE] px-4 py-3">
        <div>
          <h2 className="text-caption-l font-semibold text-black-500">Mentioned in your log, not recorded yet</h2>
          <p className="mt-0.5 text-xs text-grey-450">Your log is saved. Panda AI found these by reading it.</p>
        </div>
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="-mr-1 -mt-0.5 p-1 text-grey-450 outline-none hover:text-black-500 focus-visible:ring-2 focus-visible:ring-gray-900/10">
          <X className="size-4" strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      <ul className="divide-y divide-[#EEEEEE]">
        {shown.map((s) => (
          <li key={`${s.kind}:${s.title}`}>
            <Link
              to={`/project/${projectId}/${DESTINATION[s.kind].slug}`}
              className="group flex items-center justify-between gap-3 px-4 py-3 outline-none transition-colors hover:bg-[#F9FAFB] focus-visible:bg-[#F9FAFB]"
            >
              <span className="min-w-0">
                <span className="block truncate text-caption-l text-black-500">{s.title}</span>
                <span className="mt-0.5 block text-xs font-semibold text-[#004DE7]">{DESTINATION[s.kind].action}</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-grey-450 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={1.5} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}

FollowUpsCard.displayName = "FollowUpsCard";
