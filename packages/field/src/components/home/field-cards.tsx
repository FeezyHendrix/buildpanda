import { features } from "@/lib/feature-access";
import { Link } from "react-router-dom";
import Icon from "@/components/atoms/icon";
import { ListRow, StatusBadge } from "@/components/molecules/list-row";
import { href, router } from "@/navigation";
import { Button, PendingBadge } from "@/components/atoms";
import type { Db } from "@/db/client";
import { defaultTemplate } from "@/db/daily-log-templates-repository";
import { todayIso } from "@/db/daily-logs-repository";
import type { TaskRow } from "@/db/schema";
import { useDailyLogTemplates } from "@/hooks/use-daily-log-templates";
import { useDailyLogDay } from "@/hooks/use-daily-logs";
import { useMaterialLog } from "@/hooks/use-material-log";
import { useProjectAccess } from "@/hooks/use-project-access";
import { useTaskBoard } from "@/hooks/use-tasks";
import { formatDateTime, formatShortDate } from "@/lib/dates";
import { CardEmpty, HomeCard } from "./home-card";
interface Scope {
    db: Db;
    projectId: string;
    buildingId: string;
}
const qty = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2));
/** Today's log leads Home: it is the one record a site owes every day. */
export function TodaysLog({ db, projectId, buildingId }: Scope) {
    const today = todayIso();
    const { day, entries } = useDailyLogDay(db, projectId, today, buildingId);
    const templates = useDailyLogTemplates(db, projectId);
    const { allows } = useProjectAccess();
    const form = defaultTemplate(templates.data) ?? templates.data[0];
    const count = entries.length;
    const canCreate = allows(features.dailyLog.actions.create);
    const open = day ? `/tools/daily-log/${today}` : canCreate ? `/tools/daily-log/new?date=${today}` : "/tools/daily-log";
    const next = !day ? `/tools/daily-log/new?date=${today}` : form ? `/tools/daily-log/fill?date=${today}&templateId=${encodeURIComponent(form.id)}` : `/tools/daily-log/${today}`;
    return (
        <div className="flex flex-col gap-3 px-4 py-4">
            <Link to={href(open)} aria-label="Open Today's daily log" className="-my-1 flex min-h-11 items-center gap-3 active:opacity-60">
                <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-ink">Daily log</span>
                    <span className="block text-sm text-ink-muted">{count ? `${count} site ${count === 1 ? "note" : "notes"} today` : day ? "Started. No site notes yet" : "Not started yet"}</span>
                </span>
                <span className="text-grey-300"><Icon name="chevron-forward" size={18}/></span>
            </Link>
            {canCreate ? <Button icon={day ? "add" : undefined} variant={count ? "secondary" : "primary"} onPress={() => router.push(next as never)}>{!day ? "Start today's log" : form ? `Fill ${form.name}` : "Add a site note"}</Button> : null}
        </div>
    );
}
function isOverdue(task: TaskRow, today: string): boolean {
    return Boolean(task.dueDate && task.dueDate.slice(0, 10) < today);
}
function taskMeta(task: TaskRow, today: string): string {
    if (!task.dueDate)
        return task.priority === "High" ? "High priority" : "No due date";
    const due = task.dueDate.slice(0, 10);
    return due < today ? `Overdue since ${formatShortDate(due)}` : due === today ? "Due today" : `Due ${formatShortDate(due)}`;
}
export function TasksCard({ db, projectId, buildingId, myOpen }: Scope & {
    myOpen: readonly TaskRow[];
}) {
    const { can } = useProjectAccess();
    // opening Home keeps the board fresh, so the counts above are current
    useTaskBoard(db, projectId, buildingId, can("tasks", "viewAll"));
    const today = todayIso();
    return (
        <HomeCard title="My tasks" href="/tools/tasks">
            {myOpen.length === 0 ? <CardEmpty>Nothing assigned to you is open.</CardEmpty> : myOpen.slice(0, 3).map((task) => (
                <ListRow key={task.id} title={task.title} meta={<span className={isOverdue(task, today) ? "text-error-500" : undefined}>{taskMeta(task, today)}</span>} onPress={() => router.push(`/tools/tasks/${encodeURIComponent(task.id)}` as never)} trailing={task.isPendingSync ? <PendingBadge /> : undefined}/>
            ))}
        </HomeCard>
    );
}
export function MaterialLogCard({ db, projectId }: Omit<Scope, "buildingId">) {
    const { entries } = useMaterialLog(db, projectId);
    const recent = entries.filter((e) => e.entryType === "IN").slice(0, 3);
    return (
        <HomeCard title="Deliveries" href="/tools/material-log">
            {recent.length === 0 ? <CardEmpty>No deliveries logged yet.</CardEmpty> : recent.map((entry) => (
                <ListRow key={entry.id} title={entry.materialName} meta={`${qty(entry.quantity)} ${entry.unit} · ${formatDateTime(entry.occurredAt)}`} trailing={entry.isPendingSync ? <PendingBadge /> : entry.approvalStatus ? <StatusBadge status={entry.approvalStatus}/> : undefined}/>
            ))}
        </HomeCard>
    );
}
