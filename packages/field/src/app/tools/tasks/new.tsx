import { withProjectPermission } from "@/components/molecules/permission-gate";
import { useEffect, useState } from "react";
import { DateField } from "@/components/molecules/date-field";
import { TASK_PRIORITIES, type TaskAssignee, type TaskPriority } from "@/api/tasks";
import { Button, Field, FieldLabel, OptionRow, SelectButton, Text } from "@/components/atoms";
import { Page } from "@/components/molecules/page";
import { WorkspaceSheet } from "@/components/molecules/workspace-sheet";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useProjectBuilding } from "@/hooks/use-project-building";
import { useAssignable, useCreateTask, useTaskBoard } from "@/hooks/use-tasks";
import { isIsoDate } from "@/lib/dates";
import { useProjectAccess } from "@/lib/project-access-provider";
import { useFieldSession } from "@/lib/field-session";
import { goBack } from "@/lib/navigation";
// A task is a record the crew works from, so it is authored on a full page.
// It lands in To do on the current building's board.
/** The board says which column a new task starts in, so the form needs it first. */
function BoardColumns({ db, projectId, buildingId, onReady }: {
    db: Db;
    projectId: string;
    buildingId: string;
    onReady: (ready: boolean) => void;
}) {
    const { can } = useProjectAccess();
    const ready = useTaskBoard(db, projectId, buildingId, can("tasks", "viewAll")).columns.length > 0;
    useEffect(() => onReady(ready), [ready, onReady]);
    return null;
}
function NewTask() {
    const { projectId } = useFieldSession();
    const { buildingId } = useProjectBuilding();
    const { db } = useLocalDb();
    const createTask = useCreateTask(db, projectId, buildingId);
    const assignable = useAssignable(projectId);
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [dueDate, setDueDate] = useState("");
    const [priority, setPriority] = useState<TaskPriority>("Medium");
    const [assignee, setAssignee] = useState<TaskAssignee | null>(null);
    const [picking, setPicking] = useState(false);
    const [boardReady, setBoardReady] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const dueValid = dueDate.trim() === "" || isIsoDate(dueDate.trim());
    const canSubmit = title.trim().length > 0 && dueValid && boardReady && !saving;
    async function submit() {
        if (!canSubmit)
            return;
        setSaving(true);
        setError(null);
        try {
            await createTask({
                title: title.trim(),
                description: description.trim() || null,
                dueDate: dueDate.trim() || null,
                priority,
                assignees: assignee ? [assignee] : [],
            });
            goBack();
        }
        catch (err) {
            setSaving(false);
            setError(err instanceof Error ? err.message : "Could not add this task.");
        }
    }
    return (<Page buildingScope title="New task" onBack={() => goBack()} footer={<Button onPress={submit} disabled={!canSubmit} loading={saving}>Add task</Button>}>
      {db && projectId && buildingId ? <BoardColumns db={db} projectId={projectId} buildingId={buildingId} onReady={setBoardReady}/> : null}
      <div className="field-stack gap-5">
        {error ? (<div className="field-stack border border-error-100 bg-error-50 px-4 py-3"><Text tone="danger" className="text-sm">{error}</Text></div>) : null}
        <Field label="Task" value={title} onChangeText={setTitle} placeholder="What needs doing?" autoFocus/>
        <div className="field-stack gap-2">
          <FieldLabel>Assign to</FieldLabel>
          <SelectButton label={`Assign to: ${assignee?.name ?? "nobody"}`} onPress={() => setPicking(true)}>{assignee?.name ?? "Unassigned"}</SelectButton>
        </div>
        <OptionRow label="Priority" options={TASK_PRIORITIES} value={priority} onChange={setPriority}/>
        <DateField label="Due date" value={dueDate} onChange={setDueDate} optional placeholder="No due date"/>
        <Field label="Details" value={description} onChangeText={setDescription} placeholder="Optional" multiline/>
      </div>
      <WorkspaceSheet visible={picking} title="Assign to" loading={false} workspaces={[
            { id: "", name: "Unassigned" },
            ...assignable.map((a) => ({ id: `${a.kind}:${a.id}`, name: a.isSelf ? `${a.name} (me)` : a.name })),
        ]} activeId={assignee ? `${assignee.kind}:${assignee.id}` : ""} onSelect={(key) => {
            const found = assignable.find((a) => `${a.kind}:${a.id}` === key);
            setAssignee(found ? { kind: found.kind, id: found.id, name: found.name } : null);
            setPicking(false);
        }} onClose={() => setPicking(false)}/>
    </Page>);
}
export default withProjectPermission(NewTask, "/tools/tasks/new");
