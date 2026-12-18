import { Link } from "react-router-dom";
import { Spinner } from "@/components/atoms/spinner";
import { EmptyState } from "@/components/molecules/empty-state";
import { TakeoffTable } from "@/components/molecules/proposal-plans/takeoff-table";
import { usePreconSessions } from "@/hooks/use-precon";
import { useTakeoffs } from "@/hooks/use-takeoffs";
import type { WorkspaceTabId } from "../workspace/tabs";

interface Props {
  proposalId: string;
  onGo(tab: WorkspaceTabId): void;
}

/**
 * Every current take-off on this estimate. A row opens the measuring
 * workspace, where the marks, the evidence and the surveyor's sign-off live.
 * A take-off starts from its drawing, so the way in is the document register.
 */
export function TakeoffTab({ proposalId, onGo }: Props) {
  const { data: sessions = [], isPending } = usePreconSessions(proposalId);
  // the same drawings and measurements are a take-off folder in Measure
  const folder = (useTakeoffs().data ?? []).find((t) => t.proposalId === proposalId);

  if (isPending) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="md" />
      </div>
    );
  }
  if (sessions.length === 0) {
    return (
      <EmptyState
        title="Nothing measured yet"
        description="A take-off starts from a drawing. Open Documents, then choose Measure on the drawing you want to take quantities from."
        action={{ label: "Open Documents", onClick: () => onGo("documents") }}
      />
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <TakeoffTable sessions={sessions} isLoading={false} />
      {folder ? (
        <p className="text-caption-m text-ink-muted">
          The documents made from these measurements are in Measure.{" "}
          <Link to={`/measure/${folder.id}`} className="font-medium text-primary-600 outline-none hover:underline focus-visible:underline">
            Open the take-off folder
          </Link>
        </p>
      ) : null}
    </div>
  );
}
TakeoffTab.displayName = "TakeoffTab";
