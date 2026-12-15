import { Badge } from "@/components/atoms/badge";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/atoms/table";
import { CreateButton } from "@/components/molecules/create-button";
import { RowActionsMenu } from "@/components/molecules/row-actions-menu";
import { STATIC_ROLE_NAMES } from "@/lib/permissions";
import { formatRoleLabel } from "./utils";
import type { CustomRole } from "./types";

interface RolesSectionProps {
  roles: CustomRole[];
  canManage: boolean;
  isDeleting: boolean;
  onCreate: () => void;
  onEdit: (role: CustomRole) => void;
  onDelete: (role: CustomRole) => void;
}

/** The roles a member can hold: the ones every workspace starts with, then the ones this workspace made. */
export function RolesSection({ roles, canManage, isDeleting, onCreate, onEdit, onDelete }: RolesSectionProps) {
  return (
    <section aria-label="Roles and permissions">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[65ch] text-caption-l text-grey-450 text-pretty">
          A role sets what a member can see and do across the workspace. Built-in roles cannot be changed. Create a role for a
          particular job, such as a site supervisor who manages the schedule but not finances.
        </p>
        {canManage ? <CreateButton variant="secondary" onClick={onCreate}>Create role</CreateButton> : null}
      </div>

      <div className="mt-4 border-[0.5px] border-border bg-white">
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell>Role</TableHeaderCell>
              <TableHeaderCell>Type</TableHeaderCell>
              <TableHeaderCell>Access</TableHeaderCell>
              <TableHeaderCell align="right">
                <span className="sr-only">Actions</span>
              </TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {STATIC_ROLE_NAMES.map((name) => (
              <TableRow key={`static-${name}`}>
                <TableCell className="text-caption-l font-semibold text-black-500">{formatRoleLabel(name)}</TableCell>
                <TableCell>
                  <Badge tone="neutral" size="sm">Built in</Badge>
                </TableCell>
                <TableCell className="text-grey-450">Set by BuildPanda</TableCell>
                <TableCell />
              </TableRow>
            ))}
            {roles.map((role) => {
              const areas = Object.keys(role.permission ?? {}).length;
              return (
                <TableRow key={role.id}>
                  <TableCell className="text-caption-l font-semibold text-black-500">{formatRoleLabel(role.role)}</TableCell>
                  <TableCell>
                    <Badge tone="info" size="sm">Custom</Badge>
                  </TableCell>
                  <TableCell className="text-grey-450 tabular-nums">
                    {areas} area{areas === 1 ? "" : "s"}
                  </TableCell>
                  <TableCell align="right">
                    {canManage ? (
                      <RowActionsMenu
                        appearance="house"
                        ariaLabel={`Actions for the ${formatRoleLabel(role.role)} role`}
                        items={[
                          { label: "Edit access", onSelect: () => onEdit(role) },
                          { label: "Delete role", tone: "danger", onSelect: () => !isDeleting && onDelete(role) },
                        ]}
                      />
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
