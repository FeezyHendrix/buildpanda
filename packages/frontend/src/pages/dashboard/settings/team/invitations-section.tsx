import { useState } from "react";
import { Mail } from "lucide-react";
import { Badge } from "@/components/atoms/badge";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { Spinner } from "@/components/atoms/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/atoms/table";
import { EmptyState } from "@/components/molecules/empty-state";
import { RowActionsMenu } from "@/components/molecules/row-actions-menu";
import { formatShortDate } from "@/lib/formatters";
import { toast } from "@/lib/toast";
import { formatRoleLabel } from "./utils";
import type { Invitation } from "./types";

interface InvitationsSectionProps {
  invitations: Invitation[];
  isLoading: boolean;
  canManage: boolean;
  isCancelling: boolean;
  onCancel: (invitationId: string, options?: { onSuccess?: () => void }) => void;
  /** Offered on the empty state where the page has an invite dialog to open. */
  onInvite?: () => void;
}

/** The address the invitation email points to. Only the invited email can accept it. */
function inviteLink(invitation: Invitation): string {
  return `${window.location.origin}/accept-invitation/${invitation.id}`;
}

/** Invitations that have been sent and not yet accepted. */
export function InvitationsSection({ invitations, isLoading, canManage, isCancelling, onCancel, onInvite }: InvitationsSectionProps) {
  const [toCancel, setToCancel] = useState<Invitation | null>(null);

  function copyLink(invitation: Invitation) {
    navigator.clipboard.writeText(inviteLink(invitation)).then(
      () => toast(`Invite link copied. Only ${invitation.email} can use it.`, "success"),
      () => toast("Could not copy the link. It is also in the invitation email."),
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="md" />
      </div>
    );
  }

  if (invitations.length === 0) {
    return (
      <EmptyState
        icon={<Mail />}
        title="No pending invitations"
        description="People you invite appear here until they accept. Each invitation has a link you can copy and send yourself."
        action={canManage && onInvite ? { label: "Invite member", onClick: onInvite } : undefined}
      />
    );
  }

  return (
    <section aria-label="Invitations">
      <div className="border-[0.5px] border-border bg-white">
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell>Email</TableHeaderCell>
              <TableHeaderCell>Role</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell>Expires</TableHeaderCell>
              <TableHeaderCell align="right">
                <span className="sr-only">Actions</span>
              </TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {invitations.map((invitation) => (
              <TableRow key={invitation.id}>
                <TableCell className="text-caption-l font-semibold text-black-500">{invitation.email}</TableCell>
                <TableCell>{formatRoleLabel(invitation.role ?? "member")}</TableCell>
                <TableCell>
                  <Badge tone="warning" size="sm" dot>
                    Pending
                  </Badge>
                </TableCell>
                <TableCell className="whitespace-nowrap text-grey-450 tabular-nums">
                  {invitation.expiresAt ? formatShortDate(invitation.expiresAt) : "No expiry"}
                </TableCell>
                <TableCell align="right">
                  {canManage ? (
                    <RowActionsMenu
                      appearance="house"
                      ariaLabel={`Actions for the invitation to ${invitation.email}`}
                      items={[
                        { label: "Copy invite link", onSelect: () => copyLink(invitation) },
                        { label: "Cancel invitation", tone: "danger", onSelect: () => setToCancel(invitation) },
                      ]}
                    />
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ConfirmDialog
        open={toCancel !== null}
        onOpenChange={(open) => !open && setToCancel(null)}
        title="Cancel this invitation?"
        description={toCancel ? `${toCancel.email} will no longer be able to join with the link they were sent.` : ""}
        confirmLabel="Cancel invitation"
        variant="danger"
        loading={isCancelling}
        onConfirm={() => toCancel && onCancel(toCancel.id, { onSuccess: () => setToCancel(null) })}
      />
    </section>
  );
}
