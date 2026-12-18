import { useState } from "react";
import { CreateButton } from "@/components/molecules/create-button";
import { InviteParticipantDrawer } from "@/components/molecules/invite-participant-drawer";
import { AddCompanyMembersDrawer } from "@/components/molecules/add-company-members-drawer";
import { MemberAccessDrawer, type MemberAccessTarget } from "@/components/molecules/member-access-drawer";
import { useCanAdjustMemberAccess } from "@/hooks/use-project-members";
import { Button } from "@/components/atoms/button";
import { canResourceAction } from "@/lib/project-types";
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
  const { project, access } = useProjectContext();
  const canManageTeam = Boolean(access && canResourceAction(access, "participants", "manage"));
  const isCompanyProject = Boolean(access?.organizationId);
  const isCompanyAdmin = useCanAdjustMemberAccess(project.id);
  const [accessTarget, setAccessTarget] = useState<MemberAccessTarget | undefined>();
  const [addOpen, setAddOpen] = useState(false);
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
        <div className="flex flex-wrap items-center gap-2">
          {tab === "team" && canManageTeam && isCompanyProject ? (
            <Button variant="secondary" size="lg" onClick={() => setAddOpen(true)}>Add member</Button>
          ) : null}
          {tab === "team" && !canManageTeam ? null : (
            <CreateButton size="lg" onClick={tab === "team" ? openInvite : () => setCreateOpen(true)}>
              {tab === "team" ? "Invite member" : "Add Contact"}
            </CreateButton>
          )}
        </div>
      </div>

      {tab === "team" ? (
        <ProjectTeamTab
          projectId={project.id}
          viewer={{ canManage: canManageTeam, isCompanyAdmin }}
          onEdit={openEdit}
          onEditAccess={(p) => (p.userId ? setAccessTarget({ userId: p.userId, name: p.name?.trim() || p.email }) : undefined)}
          onInvite={openInvite}
        />
      ) : (
        <ContactsTab projectId={project.id} createOpen={createOpen} onCreateOpenChange={setCreateOpen} />
      )}

      <AddCompanyMembersDrawer projectId={project.id} open={addOpen} onOpenChange={setAddOpen} />

      <MemberAccessDrawer
        key={accessTarget?.userId ?? "none"}
        projectId={project.id}
        target={accessTarget}
        onClose={() => setAccessTarget(undefined)}
      />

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
