import { useState } from "react";
import { Link } from "react-router-dom";
import { FormDrawer } from "@/components/molecules/form-drawer";
import { SearchInput } from "@/components/atoms/search-input";
import { Spinner } from "@/components/atoms/spinner";
import { useAddProjectMembers, useMemberCandidates } from "@/hooks/use-project-members";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

function roleName(role: string): string {
  const token = role.split(",").map((t) => t.trim()).find((t) => t !== "employee") ?? role.split(",")[0] ?? "member";
  return token.charAt(0).toUpperCase() + token.slice(1).replace(/[_-]+/g, " ");
}

/**
 * Puts people who are already in the company on this project: no email, no
 * invitation. Each one is told they were added. Anyone outside the company is
 * still invited by email.
 */
export function AddCompanyMembersDrawer({ projectId, open, onOpenChange }: { projectId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data: candidates = [], isPending } = useMemberCandidates(projectId, open);
  const add = useAddProjectMembers(projectId);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  const term = search.trim().toLowerCase();
  const shown = term ? candidates.filter((c) => `${c.name} ${c.email}`.toLowerCase().includes(term)) : candidates;

  function toggle(userId: string): void {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  function close(next: boolean): void {
    onOpenChange(next);
    if (!next) {
      setSelected(new Set());
      setSearch("");
    }
  }

  function submit(): void {
    add.mutate([...selected], {
      onSuccess: ({ added }) => {
        toast(`${added === 1 ? "1 person was" : `${added} people were`} added and told by notification.`, "success");
        close(false);
      },
    });
  }

  const count = selected.size;
  return (
    <FormDrawer
      open={open}
      onOpenChange={close}
      title="Add from your company"
      description="People already in your company workspace. They get the project with what their company role allows, and a notification that they were added."
      submitLabel={count > 0 ? `Add ${count === 1 ? "1 person" : `${count} people`}` : "Add people"}
      submitDisabled={count === 0}
      submitting={add.isPending}
      error={add.error ? getApiErrorMessage(add.error, "Could not add these people.") : null}
      onSubmit={submit}
    >
      {isPending ? (
        <div className="flex justify-center py-10"><Spinner size="md" /></div>
      ) : candidates.length === 0 ? (
        <div className="flex flex-col gap-2 py-6 text-sm text-ink-muted">
          <p>Everyone in your company is already on this project. Owners and admins see every project.</p>
          <Link to="/dashboard/settings/team" className="font-medium text-primary-600 hover:underline">Invite someone new to your company</Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <SearchInput aria-label="Search your company" placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
          <ul className="flex flex-col border border-line-hair">
            {shown.map((c) => {
              const on = selected.has(c.userId);
              return (
                <li key={c.userId} className="border-b border-line-hair last:border-b-0">
                  <label className={cn("flex cursor-pointer items-center gap-3 px-3 py-2.5 select-none", on ? "bg-primary-50" : "hover:bg-surface-alt")}>
                    <input type="checkbox" checked={on} onChange={() => toggle(c.userId)} className="size-4 accent-primary-500" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{c.name}</span>
                      <span className="block truncate text-xs text-ink-muted">{c.email}</span>
                    </span>
                    <span className="shrink-0 text-xs text-ink-muted">{roleName(c.workspaceRole)}</span>
                  </label>
                </li>
              );
            })}
            {shown.length === 0 ? <li className="px-3 py-4 text-sm text-ink-muted">No one matches "{search}".</li> : null}
          </ul>
        </div>
      )}
    </FormDrawer>
  );
}

AddCompanyMembersDrawer.displayName = "AddCompanyMembersDrawer";
