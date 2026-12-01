import { useMemo, useState } from "react";
import { Avatar } from "@/components/atoms/avatar";
import { Select } from "@/components/atoms/select";
import { Spinner } from "@/components/atoms/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/atoms/table";
import { EmptyState } from "@/components/molecules/empty-state";
import { ListSearch } from "@/components/molecules/list-filter-bar";
import { RowActionsMenu } from "@/components/molecules/row-actions-menu";
import { SimpleDropdown } from "@/components/molecules/simple-dropdown";
import { formatShortDate } from "@/lib/formatters";
import { formatRoleLabel } from "./utils";
import type { Member } from "./types";

const ALL_ROLES = "__all__";

interface MembersSectionProps {
  members: Member[];
  isLoading: boolean;
  currentUserId?: string;
  canManage: boolean;
  assignableRoles: string[];
  isUpdatingRole: boolean;
  onChangeRole: (memberId: string, role: string) => void;
  onRemove: (member: Member) => void;
}

/** Everyone in the workspace: who they are, the role that sets their access, and when they joined. */
export function MembersSection({
  members,
  isLoading,
  currentUserId,
  canManage,
  assignableRoles,
  isUpdatingRole,
  onChangeRole,
  onRemove,
}: MembersSectionProps) {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState(ALL_ROLES);

  const roleOptions = useMemo(
    () => [
      { value: ALL_ROLES, label: "All roles" },
      ...[...new Set(members.map((m) => m.role))].map((role) => ({ value: role, label: formatRoleLabel(role) })),
    ],
    [members],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return members
      .filter(
        (m) =>
          (roleFilter === ALL_ROLES || m.role === roleFilter) &&
          (!needle || m.user.name.toLowerCase().includes(needle) || m.user.email.toLowerCase().includes(needle)),
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [members, roleFilter, search]);

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="md" />
      </div>
    );
  }

  return (
    <section aria-label="Members">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <ListSearch value={search} onChange={setSearch} placeholder="Search by name or email" />
        <SimpleDropdown options={roleOptions} value={roleFilter} onChange={setRoleFilter} ariaLabel="Filter by role" />
      </div>

      {filtered.length === 0 ? (
        <EmptyState variant="inline" className="mt-6" title="No one matches these filters" description="Try another name or role." />
      ) : (
        <div className="mt-4 border-[0.5px] border-border bg-white">
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>Member</TableHeaderCell>
                <TableHeaderCell>Role</TableHeaderCell>
                <TableHeaderCell>Joined</TableHeaderCell>
                <TableHeaderCell align="right">
                  <span className="sr-only">Actions</span>
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {filtered.map((member) => {
                const isSelf = member.userId === currentUserId;
                const editable = canManage && member.role !== "owner" && !isSelf;
                return (
                  <TableRow key={member.id}>
                    <TableCell>
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={member.user.name} src={member.user.image} size="sm" className="shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate text-caption-l font-semibold text-black-500">
                            {member.user.name}
                            {isSelf ? <span className="ml-2 text-xs font-medium text-grey-450">You</span> : null}
                          </p>
                          <p className="truncate text-xs text-grey-450">{member.user.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {editable ? (
                        <div className="w-40">
                          <Select
                            value={member.role}
                            options={assignableRoles.map((role) => ({ value: role, label: formatRoleLabel(role) }))}
                            onChange={(role) => role && onChangeRole(member.id, role)}
                            disabled={isUpdatingRole}
                            aria-label={`Role for ${member.user.name}`}
                            className="h-9 w-full px-3 text-caption-l"
                          />
                        </div>
                      ) : (
                        <span className="text-caption-l text-black-500">{formatRoleLabel(member.role)}</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-grey-450 tabular-nums">{formatShortDate(member.createdAt)}</TableCell>
                    <TableCell align="right">
                      {editable ? (
                        <RowActionsMenu
                          appearance="house"
                          ariaLabel={`Actions for ${member.user.name}`}
                          items={[{ label: "Remove from workspace", tone: "danger", onSelect: () => onRemove(member) }]}
                        />
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {filtered.length > 0 ? (
        <p className="mt-3 text-xs text-grey-450">
          Showing {filtered.length} of {members.length} {members.length === 1 ? "member" : "members"}
        </p>
      ) : null}
    </section>
  );
}
