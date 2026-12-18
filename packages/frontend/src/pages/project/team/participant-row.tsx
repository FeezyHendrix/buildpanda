import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "@/components/atoms/avatar";
import { Badge } from "@/components/atoms/badge";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { TableCell, TableRow } from "@/components/atoms/table";
import { RowActionsMenu, type RowActionItem } from "@/components/molecules/row-actions-menu";
import { useRemoveParticipant } from "@/hooks/use-participants";
import { useRemoveProjectMember } from "@/hooks/use-project-members";
import { formatShortDate } from "@/lib/formatters";
import type { ProjectParticipant } from "@/lib/project-types";
import { toast } from "@/lib/toast";
import { SIDE_LABEL, displayName, roleLabel, type TeamViewer } from "./shared";

/** One person with access: who they are, their role and side, whether they have accepted, and what can be done with them. */
export function ParticipantRow({
  projectId,
  participant,
  viewer,
  onEdit,
  onEditAccess,
}: {
  projectId: string;
  participant: ProjectParticipant;
  viewer: TeamViewer;
  onEdit: () => void;
  onEditAccess: () => void;
}) {
  const navigate = useNavigate();
  const [removeOpen, setRemoveOpen] = useState(false);
  const [adminInfoOpen, setAdminInfoOpen] = useState(false);
  const remove = useRemoveParticipant();
  const removeMember = useRemoveProjectMember(projectId);
  const isOwner = participant.role === "owner";
  const fromCompany = participant.source === "workspace";
  // An owner or admin sees every company project; only an added member can be taken off one.
  const companyWide = fromCompany && !participant.addedToProject;
  const companyOwner = participant.role === "workspace_owner";
  const adjusted = fromCompany && !companyWide && participant.grants !== null;
  const name = displayName(participant);
  const label = name ?? participant.email;
  const inviteUrl = participant.inviteUrl ?? null;
  const invited = participant.status === "invited";

  function copyInviteLink() {
    if (!inviteUrl) return;
    navigator.clipboard.writeText(inviteUrl).then(
      () => toast(`Invite link copied. Only ${participant.email} can use it.`, "success"),
      () => toast("Could not copy the link. Copy it from the invitation email instead."),
    );
  }

  const actions: RowActionItem[] = companyWide
    ? viewer.isCompanyAdmin && !companyOwner
      ? [{ label: "Take off this project", onSelect: () => setAdminInfoOpen(true) }]
      : []
    : fromCompany
    ? [
        ...(viewer.isCompanyAdmin ? [{ label: "Edit access", onSelect: onEditAccess }] : []),
        { label: "Remove from project", onSelect: () => setRemoveOpen(true), tone: "danger" as const },
      ]
    : [
        { label: "Edit role & access", onSelect: onEdit },
        ...(inviteUrl ? [{ label: "Copy invite link", onSelect: copyInviteLink }] : []),
        { label: invited ? "Cancel invite" : "Remove access", onSelect: () => setRemoveOpen(true), tone: "danger" },
      ];

  function confirmRemove(): void {
    const done = { onSuccess: () => setRemoveOpen(false) };
    if (fromCompany && participant.userId) removeMember.mutate(participant.userId, done);
    else remove.mutate({ projectId, participantId: participant.id }, done);
  }

  return (
    <TableRow>
      <TableCell>
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={label} size="sm" className="shrink-0 bg-[#E6EDFD] text-[#004DE7]" />
          <div className="min-w-0">
            <p className="truncate text-caption-l font-semibold text-black-500">{label}</p>
            {name ? <p className="truncate text-xs text-grey-450">{participant.email}</p> : null}
          </div>
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {roleLabel(participant.role)}
        {adjusted ? <p className="text-xs text-grey-450">Access changed for this project</p> : null}
      </TableCell>
      <TableCell className="whitespace-nowrap text-grey-450">{participant.side ? SIDE_LABEL[participant.side] : "Not set"}</TableCell>
      <TableCell>
        <Badge tone={invited ? "warning" : "success"} size="sm" dot>
          {invited ? "Invited" : "Active"}
        </Badge>
      </TableCell>
      <TableCell className="whitespace-nowrap text-grey-450 tabular-nums">{isOwner ? "Project owner" : companyWide ? "Sees every project" : formatShortDate(participant.createdAt)}</TableCell>
      <TableCell align="right">
        {isOwner || !viewer.canManage || actions.length === 0 ? null : (
          <>
            <RowActionsMenu appearance="house" ariaLabel={`Actions for ${label}`} items={actions} />
            <ConfirmDialog
              open={adminInfoOpen}
              onOpenChange={setAdminInfoOpen}
              onConfirm={() => navigate("/dashboard/settings/team")}
              title={`${label} sees every project`}
              description={`Company owners and admins see every company project. To take ${label} off this one, change their company role to Member on the company Team page. They keep every project they see now, and you can then remove them here.`}
              confirmLabel="Open company Team"
            />
            <ConfirmDialog
              open={removeOpen}
              onOpenChange={setRemoveOpen}
              onConfirm={confirmRemove}
              loading={remove.isPending || removeMember.isPending}
              title={fromCompany ? "Remove from this project?" : invited ? "Cancel this invite?" : "Remove access?"}
              description={
                fromCompany
                  ? `${label} stays in your company but will no longer see this project. Records they made are kept.`
                  : invited
                  ? `${label} will no longer be able to join with the link they were sent.`
                  : `${label} will lose access to this project. Records they made are kept.`
              }
              confirmLabel={fromCompany ? "Remove from project" : invited ? "Cancel invite" : "Remove"}
              variant="danger"
            />
          </>
        )}
      </TableCell>
    </TableRow>
  );
}

ParticipantRow.displayName = "ParticipantRow";
