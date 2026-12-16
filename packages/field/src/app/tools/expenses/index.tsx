import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { router } from "@/navigation";
import { Card, EmptyState, PendingBadge, Spinner } from "@/components/atoms";
import { ListRow } from "@/components/molecules/list-row";
import { Page } from "@/components/molecules/page";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useExpenses } from "@/hooks/use-expenses";
import { useProjectAccess } from "@/hooks/use-project-access";
import { useProject } from "@/hooks/use-projects";
import { formatShortDate } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
import { formatMoney } from "@/lib/money";
import { goBack } from "@/lib/navigation";
import { matchesStage } from "@/lib/stage-filter";
import { useStageScope } from "@/lib/stage-scope";
function ExpenseList({ db, projectId, currency }: {
    db: Db;
    projectId: string;
    currency: string | undefined;
}) {
    const { data, isPending } = useExpenses(db, projectId);
    const { stageId } = useStageScope();
    const { can, allows } = useProjectAccess();
    const viewAll = can("finances", "viewAllExpenses");
    if (isPending)
        return <div className="field-stack items-center py-12"><Spinner size="md"/></div>;
    const visible = data.filter((row) => matchesStage(row.stageId, stageId));
    if (visible.length === 0) {
        return (<EmptyState title={viewAll ? "No expenses logged" : "You haven’t logged any expenses"} description={allows(features.expenses.actions.create) ? "Log a site spend with its receipt as it happens, signal or not." : "No expenses are available to you."}/>);
    }
    // A credit or refund comes back against cost, so it counts the other way.
    const total = visible.reduce((sum, row) => sum + (row.credit ? -row.amount : row.amount), 0);
    return (<div className="field-stack gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-ink-muted">{viewAll ? "Logged" : "You logged"} {stageId ? "for this stage" : "on this project"}</span>
        <span className="text-xl font-semibold tabular-nums text-ink">{formatMoney(total, currency)}</span>
      </div>
      <Card>
        {visible.map((row) => (<ListRow key={row.id} title={row.title} meta={[formatShortDate(row.transactedAt), row.categoryLabel || row.category, row.vendor, row.receiptFileId || row.receiptStagedUri ? "Receipt" : null].filter(Boolean).join(" · ")} trailing={<span className={`flex shrink-0 flex-col items-end gap-1 text-base font-medium tabular-nums ${row.credit ? "text-success-500" : "text-ink"}`}>
              {row.credit ? "−" : ""}{formatMoney(row.amount, currency)}
              {row.isPendingSync ? <PendingBadge /> : null}
            </span>}/>))}
      </Card>
    </div>);
}
function Expenses() {
    const { projectId } = useFieldSession();
    const project = useProject(projectId);
    const { db, ready } = useLocalDb();
    const { allows } = useProjectAccess();
    return (<Page stageScope title="Expenses" onBack={() => goBack()} create={{ label: "Log expense", permission: features.expenses.actions.create, onPress: () => router.push("/tools/expenses/new") }}>
      {ready && db && projectId ? (<ExpenseList key={projectId} db={db} projectId={projectId} currency={project.data?.currency}/>) : (<div className="field-stack items-center py-12"><Spinner size="md"/></div>)}
    </Page>);
}
export default withProjectPermission(Expenses, "/tools/expenses/index");
