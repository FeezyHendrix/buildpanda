import { Navigate, useNavigate, useParams } from "react-router-dom";
import { Spinner } from "@/components/atoms/spinner";
import { EmptyState } from "@/components/molecules/empty-state";
import { usePreconSessions } from "@/hooks/use-precon";
import { useHasOrgPermission } from "@/hooks/use-organization";
import { useProposalWorkspace } from "@/hooks/use-proposals";
import { useTenderAttention, useTenderDocuments } from "@/hooks/use-tender";
import { BoqTab } from "./estimate-tabs/boq-tab";
import { DocumentsTab } from "./estimate-tabs/documents-tab";
import { OverviewTab } from "./estimate-tabs/overview-tab";
import { ProposalTab } from "./estimate-tabs/proposal-tab";
import { TakeoffTab } from "./estimate-tabs/takeoff-tab";
import { useDocumentIntake } from "./estimate-tabs/documents/use-document-intake";
import { EstimateContextBar } from "./workspace/context-bar";
import { WORKSPACE_TABS, isWorkspaceTab, type WorkspaceTabId } from "./workspace/tabs";
import { WorkspaceTabs } from "./workspace/workspace-tabs";

/**
 * One estimate, worked from the enquiry to the client's answer. The estimate
 * and its open tab are in the address. Review (design checks and questions)
 * and Packages (supplier quotes) join the tab row when they are built.
 */
export default function EstimateWorkspace() {
  const { id = "", tab: rawTab } = useParams<{ id: string; tab?: string }>();
  const navigate = useNavigate();
  const { data, isLoading, isError } = useProposalWorkspace(id);
  const { data: attention = [] } = useTenderAttention(id);
  const { data: documents = [] } = useTenderDocuments(id);
  const { data: sessions = [] } = usePreconSessions(id);
  // uploads belong to the estimate, not to the Documents tab, so changing tab loses nothing
  const intake = useDocumentIntake(id);

  // take-offs have their own permission; without it the tab is not offered and its address leads back here
  const canTakeoffs = useHasOrgPermission("takeoffs", "view");
  const tabs = WORKSPACE_TABS.filter((t) => t.id !== "takeoff" || canTakeoffs);

  if (rawTab !== undefined && (!isWorkspaceTab(rawTab) || !tabs.some((t) => t.id === rawTab))) {
    return <Navigate to={`/precon/estimates/${id}`} replace />;
  }
  const tab: WorkspaceTabId = rawTab ?? "overview";

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="md" />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="p-6">
        <EmptyState
          title="This estimate is not available"
          description="It may have been deleted, or you may not have access to it."
          action={{ label: "All estimates", onClick: () => navigate("/precon/estimates") }}
        />
      </div>
    );
  }

  const { proposal, estimate } = data;
  const waiting = attention.filter((item) => item.severity !== "info").length;
  const counts: Partial<Record<WorkspaceTabId, number>> = {
    overview: waiting,
    documents: documents.filter((d) => d.revisionStatus === "current").length,
    takeoff: sessions.length,
  };
  const go = (next: WorkspaceTabId) => navigate(next === "overview" ? `/precon/estimates/${id}` : `/precon/estimates/${id}/${next}`);

  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-20 bg-white">
        <EstimateContextBar proposal={proposal} estimate={estimate} />
        <WorkspaceTabs
          ariaLabel="Estimate sections"
          activeId={tab}
          tabs={tabs.map((t) => ({
            id: t.id,
            label: t.label,
            to: t.id === "overview" ? `/precon/estimates/${id}` : `/precon/estimates/${id}/${t.id}`,
            count: counts[t.id],
            waiting: t.id === "overview",
          }))}
        />
      </div>
      <div className="flex-1 p-6">
        {tab === "overview" ? <OverviewTab proposalId={id} attention={attention} onGo={go} /> : null}
        {tab === "documents" ? <DocumentsTab proposalId={id} jobProfile={proposal.jobProfile} intake={intake} /> : null}
        {tab === "takeoff" ? <TakeoffTab proposalId={id} onGo={go} /> : null}
        {tab === "boq" ? <BoqTab proposalId={id} proposal={proposal} estimate={estimate} onGo={go} /> : null}
        {tab === "proposal" ? <ProposalTab proposalId={id} proposal={proposal} estimate={estimate} onGo={go} /> : null}
      </div>
    </div>
  );
}
