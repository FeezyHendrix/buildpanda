import { useState } from "react";
import { Avatar } from "@/components/atoms/avatar";
import { Badge } from "@/components/atoms/badge";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { TableCell, TableRow } from "@/components/atoms/table";
import { RowActionsMenu, type RowActionItem } from "@/components/molecules/row-actions-menu";
import { useRemoveParticipant } from "@/hooks/use-participants";
import { formatShortDate } from "@/lib/formatters";
import type { ProjectParticipant } from "@/lib/project-types";
import { toast } from "@/lib/toast";
import { SIDE_LABEL, displayName, roleLabel } from "./shared";

/** One person with access: who they are, their role and side, whether they have accepted, and what can be done with them. */
export function ParticipantRow({
  projectId,
  participant,
  onEdit,
}: {
  projectId: string;
  participant: ProjectParticipant;
  onEdit: () => void;
}) {
  const [removeOpen, setRemoveOpen] = useState(false);
  const remove = useRemoveParticipant();
  const isOwner = participant.role === "owner";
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

  const actions: RowActionItem[] = [
    { label: "Edit role & access", onSelect: onEdit },
    ...(inviteUrl ? [{ label: "Copy invite link", onSelect: copyInviteLink }] : []),
    { label: invited ? "Cancel invite" : "Remove access", onSelect: () => setRemoveOpen(true), tone: "danger" },
  ];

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
      <TableCell className="whitespace-nowrap">{roleLabel(participant.role)}</TableCell>
      <TableCell className="whitespace-nowrap text-grey-450">{participant.side ? SIDE_LABEL[participant.side] : "Not set"}</TableCell>
      <TableCell>
        <Badge tone={invited ? "warning" : "success"} size="sm" dot>
          {invited ? "Invited" : "Active"}
        </Badge>
      </TableCell>
      <TableCell className="whitespace-nowrap text-grey-450 tabular-nums">{isOwner ? "Project owner" : formatShortDate(participant.createdAt)}</TableCell>
      <TableCell align="right">
        {isOwner ? null : (
          <>
            <RowActionsMenu appearance="house" ariaLabel={`Actions for ${label}`} items={actions} />
            <ConfirmDialog
              open={removeOpen}
              onOpenChange={setRemoveOpen}
              onConfirm={() => remove.mutate({ projectId, participantId: participant.id }, { onSuccess: () => setRemoveOpen(false) })}
              loading={remove.isPending}
              title={invited ? "Cancel this invite?" : "Remove access?"}
              description={
                invited
                  ? `${label} will no longer be able to join with the link they were sent.`
                  : `${label} will lose access to this project. Records they made are kept.`
              }
              confirmLabel={invited ? "Cancel invite" : "Remove"}
              variant="danger"
            />
          </>
        )}
      </TableCell>
    </TableRow>
  );
}

ParticipantRow.displayName = "ParticipantRow";
