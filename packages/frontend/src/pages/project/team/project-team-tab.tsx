import { useMemo, useState } from "react";
import { Users } from "lucide-react";
import { Spinner } from "@/components/atoms/spinner";
import { Table, TableBody, TableHead, TableHeaderCell } from "@/components/atoms/table";
import { EmptyState } from "@/components/molecules/empty-state";
import { FilterPills, ListSearch } from "@/components/molecules/list-filter-bar";
import { MetricCard } from "@/components/molecules/metric-card";
import { NumberedPagination } from "@/components/molecules/numbered-pagination";
import { SimpleDropdown } from "@/components/molecules/simple-dropdown";
import { useParticipants } from "@/hooks/use-participants";
import type { ProjectParticipant } from "@/lib/project-types";
import { ParticipantRow } from "./participant-row";
import { TEAM_PAGE_SIZE, matchesTeamSearch, roleLabel, type TeamViewer } from "./shared";

type StatusFilter = "all" | "active" | "invited";
const ALL_ROLES = "__all__";

/**
 * Everyone with access to this project: a count strip, one toolbar, one table.
 * Search, filters and paging run here over the full list, which the
 * participants endpoint returns whole. The newest person is listed first.
 */
export function ProjectTeamTab({
  projectId,
  viewer,
  onEdit,
  onEditAccess,
  onInvite,
}: {
  projectId: string;
  viewer: TeamViewer;
  onEdit: (participant: ProjectParticipant) => void;
  onEditAccess: (participant: ProjectParticipant) => void;
  onInvite: () => void;
}) {
  const { data: participants = [], isPending } = useParticipants(projectId);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [role, setRole] = useState(ALL_ROLES);
  const [page, setPage] = useState(1);

  const invited = participants.filter((p) => p.status === "invited").length;
  const active = participants.length - invited;
  const clientSide = participants.filter((p) => p.side === "client").length;
  const deliverySide = participants.filter((p) => p.side === "contractor" || p.side === "consultant").length;

  const roleOptions = useMemo(
    () => [
      { value: ALL_ROLES, label: "All roles" },
      ...[...new Set(participants.map((p) => roleLabel(p.role)))].sort((a, b) => a.localeCompare(b)).map((label) => ({ value: label, label })),
    ],
    [participants],
  );

  const filtered = useMemo(
    () =>
      participants
        .filter(
          (p) =>
            matchesTeamSearch(p, search) &&
            (role === ALL_ROLES || roleLabel(p.role) === role) &&
            (status === "all" || (status === "invited") === (p.status === "invited")),
        )
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [participants, search, role, status],
  );

  const pageCount = Math.max(1, Math.ceil(filtered.length / TEAM_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * TEAM_PAGE_SIZE, currentPage * TEAM_PAGE_SIZE);

  /** Any filter change starts again from the first page. */
  function from<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      setPage(1);
    };
  }

  if (isPending) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="md" />
      </div>
    );
  }

  return (
    <section aria-label="Project team" className="mt-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Team Members" value={active} helperText="With access now" />
        <MetricCard label="Pending Invites" value={invited} helperText={invited > 0 ? "Not accepted yet" : "Everyone has accepted"} />
        <MetricCard label="Client Side" value={clientSide} helperText="Client and their representatives" />
        <MetricCard label="Delivery Side" value={deliverySide} helperText="Contractor and consultants" />
      </div>

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <ListSearch value={search} onChange={from(setSearch)} placeholder="Search by name or email" />
        <div className="flex flex-wrap items-center gap-2">
          <FilterPills
            items={[
              { value: "all", label: "All", count: participants.length },
              { value: "active", label: "Active", count: active },
              { value: "invited", label: "Invited", count: invited },
            ]}
            value={status}
            onChange={from(setStatus)}
            ariaLabel="Filter the team by status"
          />
          <SimpleDropdown options={roleOptions} value={role} onChange={from(setRole)} ariaLabel="Filter by role" />
        </div>
      </div>

      {filtered.length === 0 ? (
        participants.length <= 1 && !search && status === "all" && role === ALL_ROLES ? (
          <EmptyState
            icon={<Users />}
            title="No one else is on this project yet"
            description="Invite the client, your site team and consultants, and choose what each of them can see."
            action={viewer.canManage ? { label: "Invite member", onClick: onInvite } : undefined}
          />
        ) : (
          <EmptyState
            variant="inline"
            className="mt-6"
            title="No one matches these filters"
            description="Try another name, status or role."
          />
        )
      ) : (
        <div className="mt-4 border-[0.5px] border-border bg-white">
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>Member</TableHeaderCell>
                <TableHeaderCell>Role</TableHeaderCell>
                <TableHeaderCell>Side</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell>Added</TableHeaderCell>
                <TableHeaderCell align="right">
                  <span className="sr-only">Actions</span>
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {visible.map((p) => (
                <ParticipantRow
                  key={p.id}
                  projectId={projectId}
                  participant={p}
                  viewer={viewer}
                  onEdit={() => onEdit(p)}
                  onEditAccess={() => onEditAccess(p)}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {filtered.length > TEAM_PAGE_SIZE ? (
        <NumberedPagination page={currentPage} pageSize={TEAM_PAGE_SIZE} total={filtered.length} noun="Team Members" onPageChange={setPage} />
      ) : filtered.length > 0 ? (
        <p className="mt-3 text-xs text-grey-450">
          Showing {filtered.length} of {participants.length} {participants.length === 1 ? "person" : "people"}
        </p>
      ) : null}
    </section>
  );
}

ProjectTeamTab.displayName = "ProjectTeamTab";
