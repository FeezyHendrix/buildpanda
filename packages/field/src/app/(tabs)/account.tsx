import { router } from "@/navigation";
import { useState } from "react";
import { Button, Card } from "@/components/atoms";
import { ListRow, Section } from "@/components/molecules/list-row";
import { useSyncState } from "@/lib/sync-provider";
import { Page } from "@/components/molecules/page";
import { useOrganizations } from "@/hooks/use-organizations";
import { useProject } from "@/hooks/use-projects";
import { useAuthGate } from "@/lib/use-auth-gate";
import { useQueryClient } from "@tanstack/react-query";
import { signOutAndClearScope, useFieldSession } from "@/lib/field-session";
export default function Account() {
    const { user } = useAuthGate();
    const queryClient = useQueryClient();
    const sync = useSyncState();
    const { projectId, organizationId } = useFieldSession();
    const [signingOut, setSigningOut] = useState(false);
    const { data: organizations, isPending: orgsPending } = useOrganizations();
    const { data: project } = useProject(projectId);
    // Undefined while in flight: "No workspace" would be a false negative here.
    const workspaceName = orgsPending
        ? undefined
        : ((organizations ?? []).find((org) => org.id === organizationId)?.name ?? "No workspace");
    return (<Page title="Account">
      <div className="flex flex-col gap-4">
        <Card><ListRow title={user?.name ?? "Signed in"} titleClassName="text-lg font-semibold" meta={user?.email}/></Card>
        <Section title="Working in">
          <Card>
            <ListRow title={workspaceName ?? "Loading…"} meta="Workspace" onPress={() => router.push("/select-workspace")}/>
            <ListRow title={project?.name ?? "Choose a project"} meta="Project" onPress={() => router.push("/select-project")}/>
          </Card>
        </Section>
        <Section title="This device">
          <Card>
            <ListRow title="Uploads and sync" meta={sync.state === "error" ? "Some records did not upload" : sync.pendingCount ? `${sync.pendingCount} waiting to upload` : "Everything is uploaded"} onPress={() => router.push("/sync")}/>
            <ListRow title="Arrange Home" meta="Choose the tools you see first" onPress={() => router.push("/tools/customise-home")}/>
          </Card>
        </Section>
      </div>

      <Button variant="danger" className="mt-6" loading={signingOut} onPress={async () => {
            setSigningOut(true);
            try {
                await signOutAndClearScope();
            }
            catch {
            }
            finally {
                queryClient.clear();
                setSigningOut(false);
                router.replace("/sign-in");
            }
        }}>
        Sign out
      </Button>
    </Page>);
}
