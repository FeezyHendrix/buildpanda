import { useState } from "react";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { FormDrawer } from "@/components/molecules/form-drawer";
import { PermissionGroupCard } from "@/components/molecules/permission-group-card";
import { useAdjustMemberAccess, useMemberAccess } from "@/hooks/use-project-members";
import { usePermissionCatalog } from "@/hooks/use-participants";
import { errorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { groupPermissionResources, humanizeAction, humanizeResource, pagesFor } from "./invite-participant-drawer/permission-labels";

type Grants = Record<string, string[]>;

/** Opening the project needs these two; the server keeps them in every adjustment too. */
const LOCKED = new Set(["project:view", "participants:view"]);

/** "employee,foreman" reads "Foreman"; "member" reads "Member". */
function companyRoleName(role: string): string {
  const tokens = role.split(",").map((t) => t.trim()).filter(Boolean);
  const words = (tokens.find((t) => t !== "employee") ?? tokens[0] ?? "member").replace(/[_-]+/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function sameGrants(a: Grants, b: Grants): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => [...(a[k] ?? [])].sort().join() === [...(b[k] ?? [])].sort().join());
}

function toggled(grants: Grants, resource: string, action: string, on: boolean): Grants {
  const current = grants[resource] ?? [];
  const next = on ? [...new Set([...current, action])] : current.filter((a) => a !== action);
  const out = { ...grants };
  if (next.length > 0) out[resource] = next;
  else delete out[resource];
  return out;
}

export interface MemberAccessTarget {
  userId: string;
  name: string;
}

/**
 * What one company member can do on this project. It opens on their current
 * access: their company role, or the adjustment made here before. Saving a set
 * that matches the role keeps them on the role, so later role changes reach them.
 */
export function MemberAccessDrawer({ projectId, target, onClose }: { projectId: string; target: MemberAccessTarget | undefined; onClose: () => void }) {
  const { data: access, isPending, error: loadError } = useMemberAccess(projectId, target?.userId);
  const { data: catalog } = usePermissionCatalog();
  const adjust = useAdjustMemberAccess(projectId);
  // Null until the first change; until then the drawer shows what they have now.
  const [edited, setEdited] = useState<Grants | null>(null);

  const role = access?.rolePermissions ?? {};
  const selection = edited ?? access?.grants ?? role;
  const followsRole = sameGrants(selection, role);
  const name = target?.name ?? "This person";

  function save(): void {
    if (!target) return;
    adjust.mutate(
      { userId: target.userId, grants: followsRole ? null : selection },
      {
        onSuccess: () => {
          toast(`Saved. ${name} will be told their access changed.`, "success");
          onClose();
        },
      },
    );
  }

  const groups = groupPermissionResources(Object.keys(catalog?.resources ?? {}));
  const rowsFor = (resources: string[]) =>
    resources.map((resource) => ({
      key: resource,
      label: humanizeResource(resource),
      hint: pagesFor(resource),
      actions: (catalog?.resources[resource] ?? []).map((action) => ({
        key: action,
        label: humanizeAction(action),
        selected: selection[resource]?.includes(action) ?? false,
        disabled: LOCKED.has(`${resource}:${action}`),
        disabledHint: "Needed to open the project",
      })),
    }));

  return (
    <FormDrawer
      open={Boolean(target)}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title="Edit access"
      description={
        access
          ? `${name} is a ${companyRoleName(access.workspaceRole)} in your company. Choose what they can do on this project only.`
          : "Choose what this person can do on this project only."
      }
      submitLabel="Save changes"
      submitting={adjust.isPending}
      submitDisabled={!access}
      error={adjust.error ? errorMessage(adjust.error) : loadError ? errorMessage(loadError) : null}
      onSubmit={save}
      footerVariant="split"
      size="roomy"
      className="w-[min(717px,100vw)]"
      headerClassName="px-10 pb-3 pt-10"
      bodyClassName="gap-0 px-10 pb-0 pt-2.25"
      footerClassName="px-10 pb-10 pt-6"
    >
      {isPending || !catalog ? (
        <div className="flex justify-center py-16">
          <Spinner size="md" />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#EFEFEF] bg-[#FAFAFA] px-4 py-3">
            <div className="flex min-w-0 flex-col gap-1">
              <Badge tone={followsRole ? "neutral" : "info"} size="sm" dot className="self-start">
                {followsRole ? "Same as their company role" : "Changed for this project"}
              </Badge>
              <p className="text-xs text-grey-450">
                {followsRole
                  ? "Changes to their company role reach this project too."
                  : "Their company role no longer decides what they can do here."}
              </p>
            </div>
            {followsRole ? null : (
              <Button type="button" variant="secondary" size="sm" onClick={() => setEdited(role)}>
                Use company role
              </Button>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-6">
            {groups.map((group) => (
              <PermissionGroupCard
                key={group.name}
                title={group.name}
                rows={rowsFor(group.resources)}
                onToggle={(resource, action, on) => setEdited(toggled(selection, resource, action, on))}
              />
            ))}
          </div>
        </>
      )}
    </FormDrawer>
  );
}

MemberAccessDrawer.displayName = "MemberAccessDrawer";
