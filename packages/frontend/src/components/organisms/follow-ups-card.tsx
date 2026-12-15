import { ArrowRight, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { FollowUpKind, FollowUpSuggestion } from "@/api/daily-logs";
import { useFeatureFlags } from "@/hooks/use-feature-flags";
import { usePendingFollowUps, type FollowUpPrefill } from "@/hooks/use-follow-ups";
import type { FeatureFlagKey } from "@/lib/feature-flags";

/** Where each kind of record is made. The server only sends kinds this person may record. */
const DESTINATION: Record<FollowUpKind, { action: string; slug: string; flag?: FeatureFlagKey }> = {
  crew: { action: "Add the head count to the day", slug: "schedules/daily-log" },
  delivery: { action: "Record the delivery", slug: "material-log", flag: "commercial.materialsLedger" },
  materialRequest: { action: "Request the material", slug: "materials", flag: "commercial.materialsEquipment" },
  expense: { action: "Record the expense", slug: "finances/expenses", flag: "commercial.finances" },
  invoice: { action: "Record the invoice", slug: "finances/budget-invoices?tab=invoices", flag: "commercial.finances" },
  inspection: { action: "Request the inspection", slug: "inspections", flag: "quality.inspections" },
  rfi: { action: "Raise an RFI", slug: "rfis", flag: "workflow.rfis" },
  risk: { action: "Add to the risk register", slug: "risks" },
  lookAhead: { action: "Plan it in a look-ahead", slug: "look-aheads", flag: "projects.schedule" },
  task: { action: "Create the task", slug: "tasks" },
};

/**
 * Shown after a log is saved, when the entry mentions something the project has
 * no record of. Choosing a row opens that record's own form, filled in from the
 * entry. The card stays in the corner across pages until every row is dealt
 * with or it is dismissed.
 */
export function FollowUpsCard({ projectId }: { projectId: string }) {
  const { pending, set, remove } = usePendingFollowUps(projectId);
  const { data: flags } = useFeatureFlags();
  const navigate = useNavigate();
  // a page that is switched off for this workspace is not offered
  const shown = (pending?.suggestions ?? []).filter((s) => {
    const destination = DESTINATION[s.kind];
    return destination && (!destination.flag || (flags?.flags.find((f) => f.key === destination.flag)?.enabled ?? false));
  });
  if (!pending || shown.length === 0) return null;

  function open(suggestion: FollowUpSuggestion): void {
    const followUp: FollowUpPrefill = { kind: suggestion.kind, logDate: pending!.logDate, title: suggestion.title, fields: suggestion.fields };
    remove(suggestion);
    navigate(`/project/${projectId}/${DESTINATION[suggestion.kind].slug}`, { state: { followUp } });
  }

  return (
    <aside
      role="status"
      aria-label="Not recorded yet"
      className="follow-ups-card fixed bottom-20 right-6 z-40 w-[min(380px,calc(100vw-2rem))] border border-[#EBEBEB] bg-white shadow-[0_12px_32px_-12px_rgba(17,24,39,0.25)]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[#EEEEEE] px-4 py-3">
        <div>
          <h2 className="text-caption-l font-semibold text-black-500">Mentioned in your log, not recorded yet</h2>
          <p className="mt-0.5 text-xs text-grey-450">Choose one and Panda AI fills in the form from your log. You check it and save.</p>
        </div>
        <button type="button" onClick={() => set(null)} aria-label="Dismiss" className="-mr-1 -mt-0.5 p-1 text-grey-450 outline-none hover:text-black-500 focus-visible:ring-2 focus-visible:ring-gray-900/10">
          <X className="size-4" strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      <ul className="max-h-[50vh] divide-y divide-[#EEEEEE] overflow-y-auto">
        {shown.map((s) => (
          <li key={`${s.kind}:${s.title}`}>
            <button
              type="button"
              onClick={() => open(s)}
              className="group flex w-full items-center justify-between gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-[#F9FAFB] focus-visible:bg-[#F9FAFB]"
            >
              <span className="min-w-0">
                <span className="block truncate text-caption-l text-black-500">{s.title}</span>
                <span className="mt-0.5 block text-xs font-semibold text-[#004DE7]">{DESTINATION[s.kind].action}</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-grey-450 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={1.5} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

FollowUpsCard.displayName = "FollowUpsCard";
