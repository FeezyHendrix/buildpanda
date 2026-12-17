import { router } from "@/navigation";
import { PendingBadge } from "@/components/atoms";
import { ListRow } from "@/components/molecules/list-row";
import type { Db } from "@/db/client";
import { useExpenses } from "@/hooks/use-expenses";
import { useKeyDates } from "@/hooks/use-key-dates";
import { useProject } from "@/hooks/use-projects";
import { useProjectUpdates } from "@/hooks/use-updates";
import { formatShortDate, localIsoDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { matchesStage } from "@/lib/stage-filter";
import { useStageScope } from "@/lib/stage-scope";
import { CardEmpty, HomeCard } from "./home-card";
/** Progress and the next key dates — what the schedule means for this week. */
export function ScheduleCard({ projectId }: {
    projectId: string;
}) {
    const project = useProject(projectId);
    const dates = useKeyDates(projectId, true, null);
    const scope = useStageScope();
    const progress = scope.stageId ? scope.stage?.progressPercent : project.data?.progressPercent;
    const percent = typeof progress === "number" && Number.isFinite(progress) ? Math.max(0, Math.min(100, progress)) : undefined;
    const upcoming = (dates.data ?? [])
        .filter((date) => !date.actualDate && date.targetDate &&
        matchesStage(date.linkedActivityId ? scope.activityStages.get(date.linkedActivityId) : undefined, scope.stageId))
        .sort((a, b) => a.targetDate!.localeCompare(b.targetDate!))
        .slice(0, 2);
    return (
        <HomeCard title={scope.stageId ? "Stage progress" : "Progress"} href="/(tabs)/schedule">
            <div className="flex flex-col gap-2 px-4 py-4">
                <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-base font-medium text-ink">{scope.stage?.name ?? "Whole project"}</span>
                    <span className="text-xl font-semibold tabular-nums text-ink">{percent === undefined ? "Not set" : `${Math.round(percent)}%`}</span>
                </div>
                <div className="h-2 overflow-hidden bg-grey-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                    <div className="h-2 bg-primary-500" style={{ width: `${percent ?? 0}%` }}/>
                </div>
            </div>
            {upcoming.map((date) => <ListRow key={date.id} title={date.label} meta={`Key date · ${formatShortDate(date.targetDate!.slice(0, 10))}`} onPress={() => router.push(`/tools/schedule/key-dates/${date.id}` as never)}/>)}
        </HomeCard>
    );
}
export function ExpensesCard({ db, projectId }: {
    db: Db;
    projectId: string;
}) {
    const { data } = useExpenses(db, projectId);
    const project = useProject(projectId);
    const currency = project.data?.currency;
    const weekAgo = localIsoDate(new Date(Date.now() - 6 * 86400000));
    const thisWeek = data.filter((row) => row.transactedAt.slice(0, 10) >= weekAgo);
    const total = thisWeek.reduce((sum, row) => sum + (row.credit ? -row.amount : row.amount), 0);
    return (
        <HomeCard title="Expenses" href="/tools/expenses">
            <div className="flex items-baseline justify-between gap-3 px-4 py-4">
                <span className="text-base text-ink-muted">Last 7 days</span>
                <span className="text-xl font-semibold tabular-nums text-ink">{formatMoney(total, currency)}</span>
            </div>
            {thisWeek.slice(0, 3).map((row) => (
                <ListRow key={row.id} title={row.title} meta={`${formatShortDate(row.transactedAt)} · ${row.categoryLabel || row.category}`} trailing={<span className="flex flex-col items-end gap-1 text-base font-medium tabular-nums text-ink">{row.credit ? "−" : ""}{formatMoney(row.amount, currency)}{row.isPendingSync ? <PendingBadge /> : null}</span>}/>
            ))}
        </HomeCard>
    );
}
export function UpdatesCard({ db, projectId }: {
    db: Db;
    projectId: string;
}) {
    const updates = useProjectUpdates(db, projectId);
    const latest = updates.data.slice(0, 2);
    return (
        <HomeCard title="Updates" href="/tools/updates">
            {latest.length === 0 ? <CardEmpty>{updates.error ? "Updates are unavailable. Try again when connected." : "No updates yet."}</CardEmpty> : latest.map((update) => (
                <ListRow key={update.id} title={update.title} meta={`${update.author.name || "Project team"} · ${formatShortDate(update.createdAt)} · ${update.category}`} onPress={() => router.push(`/tools/updates/${update.id}` as never)} trailing={update.isPendingSync ? <PendingBadge /> : undefined}/>
            ))}
        </HomeCard>
    );
}
