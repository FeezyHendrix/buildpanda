import { RichContent } from "@/components/rich-text/rich-content";
import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import Ionicons from "@/components/atoms/icon";
import { router } from "@/navigation";
import { useState } from "react";
import { Badge, Card, EmptyState, PendingBadge, Spinner, Text } from "@/components/atoms";
import { ListRow } from "@/components/molecules/list-row";
import { Page } from "@/components/molecules/page";
import { SegmentedTabs } from "@/components/molecules/segmented-tabs";
import type { Db } from "@/db/client";
import type { MaterialLedgerEntryRow, MaterialStockRow } from "@/db/schema";
import { useLocalDb } from "@/db/provider";
import { useMaterialLog } from "@/hooks/use-material-log";
import { useProjectAccess } from "@/hooks/use-project-access";
import { formatDateTime } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
import { goBack } from "@/lib/navigation";
import { matchesStage } from "@/lib/stage-filter";
import { useStageScope } from "@/lib/stage-scope";
type Tab = "log" | "stock";
const TABS = [
    { key: "log", label: "Log" },
    { key: "stock", label: "Stock" },
] as const;
const qty = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2));
function approvalLabel(row: MaterialLedgerEntryRow): string | null {
    if (row.isPendingSync)
        return null; // the pending badge says it
    if (row.status === "Voided" || row.entryType === "VOID")
        return "Voided";
    return row.approvalStatus === "Pending" ? "Awaiting approval" : row.approvalStatus;
}
function EntryRow({ row }: {
    row: MaterialLedgerEntryRow;
}) {
    const received = row.entryType === "IN";
    const label = approvalLabel(row);
    const voided = row.status === "Voided" || row.entryType === "VOID";
    const meta = [formatDateTime(row.occurredAt), row.loggedByName, row.stageName].filter(Boolean).join(" · ");
    return (<ListRow titleClassName={voided ? "line-through" : undefined} title={row.materialName} meta={meta} leading={<span className={received ? "text-primary-500" : "text-ink-muted"}>
        <Ionicons name={received ? "arrow-down-circle-outline" : row.entryType === "VOID" ? "close-circle-outline" : "arrow-up-circle-outline"} size={26}/>
      </span>} trailing={<span className="flex shrink-0 flex-col items-end gap-1 text-right text-base font-medium tabular-nums text-ink">
        <span className="whitespace-nowrap">{received ? "+" : row.entryType === "VOID" ? "" : "−"}{qty(row.quantity)} {row.unit}</span>
        {row.isPendingSync ? <PendingBadge /> : label && label !== "Approved" ? <Badge tone={voided ? "neutral" : "warning"}>{label}</Badge> : null}
      </span>}>
        {received ? <span className="mt-0.5 block text-sm text-ink-muted">{row.materialOrderTitle ? `Order: ${row.materialOrderTitle}` : "Unplanned delivery"}</span> : null}
        {row.notesHtml ? <RichContent html={row.notesHtml} projectId={row.projectId}/> : null}
      </ListRow>);
}
function StockRow({ row }: {
    row: MaterialStockRow;
}) {
    const short = row.onHandQty < 0 || row.lowStock;
    return (<ListRow title={row.materialName} meta={row.locationKey !== "default" ? row.locationKey : undefined} trailing={<span className={`shrink-0 whitespace-nowrap text-base font-semibold tabular-nums ${short ? "text-error-500" : "text-ink"}`}>{qty(row.onHandQty)} {row.unit}</span>}/>);
}
function Empty({ title, body }: {
    title: string;
    body: string;
}) {
    return (<EmptyState title={title} description={body}/>);
}
function Ledger({ db, projectId, tab }: {
    db: Db;
    projectId: string;
    tab: Tab;
}) {
    const { entries, stock, isPending } = useMaterialLog(db, projectId);
    const { stageId } = useStageScope();
    if (isPending)
        return <div className="field-stack items-center py-12"><Spinner size="md"/></div>;
    if (tab === "stock") {
        return stock.length === 0 ? (<Empty title="No stock yet" body="Stock builds up as deliveries are logged and approved."/>) : (<div className="field-stack gap-2">
        <Text tone="secondary" className="text-sm">Received minus used, counting approved entries only.</Text>
        <Card>{stock.map((row) => <StockRow key={row.id} row={row}/>)}</Card>
      </div>);
    }
    const visible = entries.filter((row) => matchesStage(row.stageId, stageId));
    return visible.length === 0 ? (<Empty title="Nothing logged yet" body="Log each delivery as it arrives on site. A manager approves it before it counts in stock."/>) : (<Card>{visible.map((row) => <EntryRow key={row.id} row={row}/>)}</Card>);
}
function MaterialLog() {
    const { projectId } = useFieldSession();
    const { db, ready } = useLocalDb();
    const { can } = useProjectAccess();
    const [tab, setTab] = useState<Tab>("log");
    return (<Page stageScope title="Material log" onBack={() => goBack()} create={{ label: "Log material", permission: features.materialLog.actions.create, onPress: () => router.push("/tools/material-log/new") }}>
      <div className="field-stack gap-4">
        <SegmentedTabs tabs={TABS} active={tab} onChange={setTab}/>
        {ready && db && projectId ? (<Ledger key={projectId} db={db} projectId={projectId} tab={tab}/>) : (<div className="field-stack items-center py-12"><Spinner size="md"/></div>)}
      </div>
    </Page>);
}
export default withProjectPermission(MaterialLog, "/tools/material-log/index");
