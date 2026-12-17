import { features } from "@/lib/feature-access";
import { PermissionGate, withProjectPermission } from "@/components/molecules/permission-gate";
import Ionicons from "@/components/atoms/icon";
import { router } from "@/navigation";
import type { ComponentProps } from "react";
import { Card } from "@/components/atoms";
import { ListRow, Section } from "@/components/molecules/list-row";
import { Page } from "@/components/molecules/page";
import { useAllowedTools } from "@/hooks/use-home-tools";
import { useProject } from "@/hooks/use-projects";
import { useModuleFlags } from "@/lib/module-flags";
import { useFieldSession } from "@/lib/field-session";
import type { HomeToolKey } from "@/lib/home-tools";
// Every tool, grouped. Home leads with the ones this person uses most; this is
// where the rest live. Labels and permissions come from the Home catalogue.
const GROUPS: {
    title: string;
    tools: {
        key: HomeToolKey;
        label?: string;
        helper: string;
    }[];
}[] = [
    { title: "On site", tools: [
            { key: "dailyLog", helper: "People, weather and work on site" },
            { key: "tasks", helper: "Your tasks and the building's board" },
            { key: "materialLog", helper: "Deliveries received and stock on hand" },
            { key: "expenses", helper: "Site spending with receipts" },
            { key: "updates", helper: "Progress and reports from the team" },
        ] },
    { title: "Plan and track", tools: [
            { key: "schedule", helper: "Build stages, activities and key dates" },
            { key: "lookAheads", helper: "Plan the next stretch of work" },
            { key: "plans", label: "Plan review", helper: "Mark up drawings on site" },
        ] },
    { title: "Coordinate", tools: [
            { key: "rfis", helper: "Requests for information" },
            { key: "changeRequests", label: "Change requests", helper: "Scope, cost and time changes" },
            { key: "materialOrders", label: "Material orders", helper: "Request materials and track deliveries" },
            { key: "materialApprovals", label: "Material approvals", helper: "Review before ordering or installing" },
        ] },
];
function Tools() {
    const { projectId } = useFieldSession();
    const project = useProject(projectId);
    const { isOn } = useModuleFlags();
    const allowed = new Map(useAllowedTools().map((tool) => [tool.key, tool]));
    return (<Page title="Tools" projectName={project.data?.name} projectPending={project.isPending} onPressProject={() => router.push("/select-project")}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
        <PermissionGate permission={features.project.read} when={isOn('/tools/panda-ai')}>
          <Card><ListRow title="Ask Panda AI" meta="Questions about this project, answered from its records" leading={<ToolIcon name="sparkles-outline"/>} onPress={() => router.push("/tools/panda-ai")}/></Card>
        </PermissionGate>
        {GROUPS.map((group) => {
            const tools = group.tools.flatMap((entry) => {
                const tool = allowed.get(entry.key);
                return tool ? [{ ...tool, label: entry.label ?? tool.label, helper: entry.helper }] : [];
            });
            if (tools.length === 0)
                return null;
            return (<Section key={group.title} title={group.title}>
              <Card>{tools.map((tool) => <ListRow key={tool.key} title={tool.label} meta={tool.helper} leading={<ToolIcon name={tool.icon}/>} onPress={() => router.push(tool.href as never)}/>)}</Card>
            </Section>);
        })}
      </div>
    </Page>);
}
function ToolIcon({ name }: { name: ComponentProps<typeof Ionicons>["name"] }) {
    return <span className="flex w-7 justify-center text-primary-500"><Ionicons name={name} size={25}/></span>;
}
export default withProjectPermission(Tools, "/(tabs)/tools");
