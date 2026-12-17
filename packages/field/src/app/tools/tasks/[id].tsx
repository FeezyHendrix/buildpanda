import { RecordHeader } from "@/components/molecules/record-header";
import { RichContent } from "@/components/rich-text/rich-content";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { useLocalSearchParams } from "@/navigation";
import { useState } from "react";
import { EmptyState, OptionRow, Spinner } from "@/components/atoms";
import { Page } from "@/components/molecules/page";
import { DetailFields } from "@/components/molecules/schedule/detail-fields";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { parseAssignees } from "@/db/tasks-repository";
import { useProjectAccess } from "@/hooks/use-project-access";
import { useMoveTask, useTask, useTaskBoard } from "@/hooks/use-tasks";
import { formatDate } from "@/lib/dates";
import { useProjectBuilding } from "@/hooks/use-project-building";
import { useFieldSession } from "@/lib/field-session";
import { goBack } from "@/lib/navigation";
// Status is the board column, so moving a task is how its status changes. The
// rest of a task (subtasks, links, comments) is worked on the web.
function TaskDetail({ db, projectId, taskId }: {
    db: Db;
    projectId: string;
    taskId: string;
}) {
    const { data: task, isPending } = useTask(db, taskId);
    const { can } = useProjectAccess();
    // Opened straight from a link or after a reload, nothing has loaded this record yet.
    const { buildingId } = useProjectBuilding();
    const board = useTaskBoard(db, projectId, task?.buildingId ?? buildingId ?? "", can("tasks", "viewAll"));
    const moveTask = useMoveTask(db, projectId);
    const [error, setError] = useState<string | null>(null);
    if (isPending)
        return <div className="field-stack items-center py-12"><Spinner size="md"/></div>;
    if (!task) {
        return (<EmptyState title="Not loaded yet" description="It appears here as soon as it loads. If it does not, it may have been deleted or reassigned."/>);
    }
    async function move(columnId: string) {
        if (!task || columnId === task.columnId)
            return;
        setError(null);
        try {
            await moveTask(task.id, columnId);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Could not move this task.");
        }
    }
    const assignees = parseAssignees(task.assignees).map((a) => a.name);
    return (<div className="field-stack gap-4">
      <RecordHeader title={task.title} pending={task.isPendingSync}>
        {task.description || task.descriptionHtml ? <RichContent html={task.descriptionHtml} text={task.description}/> : null}
        {error ? <p role="alert" className="border border-error-100 bg-error-50 px-4 py-3 text-sm text-error-500">{error}</p> : null}
        {board.columns.length > 0 ? <OptionRow label="Status" options={board.columns.map((c) => ({ value: c.id, label: c.name }))} value={task.columnId} onChange={(next) => void move(next)}/> : null}
      </RecordHeader>
      <DetailFields fields={[
            { label: "Due", value: task.dueDate ? formatDate(task.dueDate) : null },
            { label: "Priority", value: task.priority },
            { label: "Assigned to", value: assignees.join(", ") || "Nobody" },
            ...(task.subtaskTotal ? [{ label: "Checklist", value: `${task.subtaskDone} of ${task.subtaskTotal} done` }] : []),
            ...(task.createdByName ? [{ label: "Created by", value: task.createdByName }] : []),
        ]}/>
    </div>);
}
function TaskDetailScreen() {
    const { id } = useLocalSearchParams<{
        id: string;
    }>();
    const { projectId } = useFieldSession();
    const { db, ready } = useLocalDb();
    return (<Page title="Task" onBack={() => goBack()}>
      {ready && db && projectId && id ? (<TaskDetail key={id} db={db} projectId={projectId} taskId={id}/>) : (<div className="field-stack items-center py-12"><Spinner size="md"/></div>)}
    </Page>);
}
export default withProjectPermission(TaskDetailScreen, "/tools/tasks/[id]");
