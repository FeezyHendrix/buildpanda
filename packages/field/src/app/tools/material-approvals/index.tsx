import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import { router } from "@/navigation";
import { useMemo, useState } from "react";
import type { ApprovalStatus } from "@/api/material-approvals";
import { PendingBadge, Spinner } from "@/components/atoms";

import { ListRow, StatusBadge } from "@/components/molecules/list-row";
import { Page } from "@/components/molecules/page";
import { SearchableList } from "@/components/molecules/searchable-list";
import { SegmentedTabs, type SegmentedTab } from "@/components/molecules/segmented-tabs";
import type { Db } from "@/db/client";
import type { LocalMaterialApproval } from "@/db/material-approvals-repository";
import { useLocalDb } from "@/db/provider";
import { useLocalMaterialApprovals } from "@/hooks/use-material-approvals";
import { formatShortDate } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
type Filter = "all" | ApprovalStatus;
const FILTERS: readonly SegmentedTab<Filter>[] = [
    { key: "all", label: "All" },
    { key: "Pending", label: "Pending" },
    { key: "Resubmit", label: "Resubmit" },
    { key: "Approved", label: "Approved" },
    { key: "Rejected", label: "Rejected" },
] as const;
/** Each tab says what it would hold, so an empty one is a fact rather than a puzzle. */
const EMPTY_COPY: Record<Filter, {
    title: string;
    body: string;
}> = {
    all: {
        title: "No material approval requests yet",
        body: "Raise one to get a material and its specification signed off before it is ordered.",
    },
    Pending: {
        title: "Nothing is waiting for a decision",
        body: "Every request on this project has been decided. New requests appear here until a reviewer acts on them.",
    },
    Resubmit: {
        title: "Nothing has been sent back",
        body: "Requests a reviewer asked to be changed and resubmitted appear here.",
    },
    Approved: {
        title: "Nothing has been approved yet",
        body: "Requests appear here once a reviewer signs them off.",
    },
    Rejected: {
        title: "Nothing has been rejected",
        body: "Requests a reviewer turned down appear here.",
    },
};
function facts(approval: LocalMaterialApproval): string {
    const neededBy = formatShortDate(approval.neededBy);
    return [
        `${approval.quantity} ${approval.unit}`,
        approval.supplier,
        neededBy ? `needed ${neededBy}` : null,
        approval.phaseName,
    ]
        .filter(Boolean)
        .join(" · ");
}
function ApprovalRow({ approval }: {
    approval: LocalMaterialApproval;
}) {
    return (<ListRow title={approval.title} meta={<>{approval.materialName}<br/>{facts(approval)}{approval.commentCount > 0 ? ` · ${approval.commentCount} ${approval.commentCount === 1 ? "comment" : "comments"}` : ""}</>} onPress={() => router.push({ pathname: '/tools/material-approvals/[id]', params: { id: approval.id } })} trailing={approval.isPendingSync ? <PendingBadge /> : <StatusBadge status={approval.status}/>}/>);
}
function ApprovalList({ db, projectId, filter, onFilter }: {
    db: Db;
    projectId: string;
    filter: Filter;
    onFilter: (filter: Filter) => void;
}) {
    const { data, isPending } = useLocalMaterialApprovals(db, projectId);
    const rows = useMemo(() => (filter === "all" ? data : data.filter((row) => row.status === filter)), [data, filter]);
    return (<SearchableList data={rows} loading={isPending} fields={(row) => [row.title, row.materialName, row.supplier, row.phaseName, row.status]} filters={<SegmentedTabs tabs={FILTERS} active={filter} onChange={onFilter}/>} placeholder="Search material approvals" emptyTitle={EMPTY_COPY[filter].title} emptyBody={EMPTY_COPY[filter].body} renderItem={(approval) => <ApprovalRow approval={approval}/>}/>);
}
function MaterialApprovals() {
    const { projectId } = useFieldSession();
    const { db, ready } = useLocalDb();
    const [filter, setFilter] = useState<Filter>("all");
    return (<Page stageScope scroll={false} title="Material approvals" onBack={() => goBack()} create={{ label: "New approval request", permission: features.materialApprovals.actions.create, onPress: () => router.push('/tools/material-approvals/new') }}>

      {ready && db && projectId ? (<ApprovalList key={projectId} db={db} projectId={projectId} filter={filter} onFilter={setFilter}/>) : (<div className="field-stack items-center py-12">
          <Spinner size="md"/>
        </div>)}
    </Page>);
}
export default withProjectPermission(MaterialApprovals, "/tools/material-approvals");
