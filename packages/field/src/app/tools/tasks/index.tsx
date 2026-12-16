import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { router } from "@/navigation";
import { useState } from "react";
import { Card, EmptyState, PendingBadge, Spinner, Text } from "@/components/atoms";
import { BuildingUnavailable } from "@/components/molecules/building-unavailable";
import { ListRow } from "@/components/molecules/list-row";
import { Page } from "@/components/molecules/page";
import { SegmentedTabs } from "@/components/molecules/segmented-tabs";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import type { TaskRow } from "@/db/schema";
import { parseAssignees } from "@/db/tasks-repository";
import { isMyTask } from "@/db/record-visibility";
import { useProjectAccess } from "@/hooks/use-project-access";
import { useProjectBuilding } from "@/hooks/use-project-building";
import { useTaskBoard } from "@/hooks/use-tasks";
import { formatShortDate } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
import { goBack } from "@/lib/navigation";
type Tab = "mine" | "all";
const TABS = [
    { key: "mine", label: "My tasks" },
    { key: "all", label: "All tasks" },
] as const;
function taskMeta(row: TaskRow): string {
    const names = parseAssignees(row.assignees).map((a) => a.name);
    return [
        row.dueDate ? `Due ${formatShortDate(row.dueDate)}` : null,
        row.priority === "High" ? "High priority" : null,
        names.length ? names.join(", ") : "Unassigned",
        row.subtaskTotal ? `${row.subtaskDone}/${row.subtaskTotal} done` : null,
    ].filter(Boolean).join(" · ");
}
function TaskList({ db, projectId, buildingId, full, tab }: {
    db: Db;
    projectId: string;
    buildingId: string;
    full: boolean;
    tab: Tab;
}) {
    const board = useTaskBoard(db, projectId, buildingId, full);
    const { userId } = useProjectAccess();
    if (board.isPending)
        return <div className="field-stack items-center py-12"><Spinner size="md"/></div>;
    const visible = tab === "all" ? board.tasks : board.tasks.filter((t) => isMyTask(t, userId));
    if (visible.length === 0) {
        return (<EmptyState title={tab === "all" ? "No tasks on this board" : "No tasks for you yet"} description={tab === "all" ? "Tasks added to this board appear here." : "Tasks you create or are assigned to appear here, ready to work offline."}/>);
    }
    return (<div className="field-stack gap-6">
      {board.columns.map((column) => {
            const inColumn = visible.filter((t) => t.columnId === column.id);
            if (inColumn.length === 0)
                return null;
            return (<div key={column.id} className="field-stack gap-2">
            <Text weight="semibold" className="text-base">{column.name} <Text tone="secondary" className="text-sm">{inColumn.length}</Text></Text>
            <Card>
              {inColumn.map((task) => (<ListRow key={task.id} title={task.title} meta={taskMeta(task)} onPress={() => router.push(`/tools/tasks/${encodeURIComponent(task.id)}`)} trailing={task.isPendingSync ? <PendingBadge /> : undefined}/>))}
            </Card>
          </div>);
        })}
    </div>);
}
function Tasks() {
    const { projectId } = useFieldSession();
    const { buildingId, isLoading: buildingsLoading, accessDenied: buildingsDenied, refetch: reloadBuildings } = useProjectBuilding();
    const { db, ready } = useLocalDb();
    const { can } = useProjectAccess();
    const full = can("tasks", "viewAll");
    const [tab, setTab] = useState<Tab>("mine");
    return (<Page buildingScope title="Tasks" onBack={() => goBack()} create={{ label: "New task", permission: features.tasks.actions.create, onPress: () => router.push("/tools/tasks/new") }}>
      <div className="field-stack gap-4">
        {full ? <SegmentedTabs tabs={TABS} active={tab} onChange={setTab}/> : null}
        {ready && db && projectId && buildingId ? (<TaskList key={`${projectId}:${buildingId}`} db={db} projectId={projectId} buildingId={buildingId} full={full} tab={full ? tab : "mine"}/>) : !ready || buildingsLoading ? (<div className="field-stack items-center py-12"><Spinner size="md"/></div>) : (<BuildingUnavailable denied={buildingsDenied} onReload={() => void reloadBuildings()}/>)}
      </div>
    </Page>);
}
export default withProjectPermission(Tasks, "/tools/tasks/index");
