import { useState } from "react";
import { CreateButton } from "@/components/molecules/create-button";
import { InviteParticipantDrawer } from "@/components/molecules/invite-participant-drawer";
import { useSetPageTitle } from "@/contexts/page-title-context";
import { useUrlState } from "@/hooks/use-url-state";
import { useProjectContext } from "@/layouts/project-layout";
import type { ProjectParticipant } from "@/lib/project-types";
import { ContactsTab } from "./team/contacts-tab";
import { ProjectTeamTab } from "./team/project-team-tab";
import { TEAM_TABS, type TeamTabId } from "./team/shared";
import { TeamTabs } from "./team/team-tabs";

const TAB_IDS = TEAM_TABS.map((t) => t.id);

/**
 * My Team: the people with access to the project, and the contacts delivering
 * it. The tab lives in `?tab=`, so a link or a reload lands on the same list.
 */
export default function ProjectTeam() {
  useSetPageTitle("My Team", "The people on this project and the contacts delivering it.");
  const { project } = useProjectContext();
  const [tab, setTab] = useUrlState<TeamTabId>("tab", "team", TAB_IDS);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ProjectParticipant | undefined>();
  const [createOpen, setCreateOpen] = useState(false);

  function openInvite(): void {
    setEditTarget(undefined);
    setDrawerOpen(true);
  }

  function openEdit(participant: ProjectParticipant): void {
    setEditTarget(participant);
    setDrawerOpen(true);
  }

  return (
    <div className="w-full px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TeamTabs value={tab} onChange={setTab} />
        <CreateButton size="lg" onClick={tab === "team" ? openInvite : () => setCreateOpen(true)}>
          {tab === "team" ? "Invite member" : "Add Contact"}
        </CreateButton>
      </div>

      {tab === "team" ? (
        <ProjectTeamTab projectId={project.id} onEdit={openEdit} onInvite={openInvite} />
      ) : (
        <ContactsTab projectId={project.id} createOpen={createOpen} onCreateOpenChange={setCreateOpen} />
      )}

      <InviteParticipantDrawer
        key={editTarget ? editTarget.id : "invite"}
        open={drawerOpen}
        onOpenChange={(open) => {
          setDrawerOpen(open);
          if (!open) setEditTarget(undefined);
        }}
        projectId={project.id}
        initial={editTarget}
      />
    </div>
  );
}
