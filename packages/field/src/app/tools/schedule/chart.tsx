import { withProjectPermission } from "@/components/molecules/permission-gate";
import { useState } from "react";
import { EmptyState, Spinner } from "@/components/atoms";
import { GanttChart } from "@/components/molecules/schedule/gantt-chart";
import { Page } from "@/components/molecules/page";
import { SearchField } from "@/components/molecules/search-field";
import { StaleBanner } from "@/components/molecules/stale-banner";
import { useActivities } from "@/hooks/use-activities";
import { useFieldSession } from "@/lib/field-session";
import { goBack } from "@/lib/navigation";
import { matchesSearch } from "@/lib/search";
function ProjectChart() {
    const { projectId } = useFieldSession();
    const activities = useActivities(projectId);
    const [query, setQuery] = useState("");
    const data = (activities.data ?? []).filter((activity) => matchesSearch(query, [activity.name, activity.phaseName, activity.location, activity.status]));
    return (<Page stageScope buildingScope title="Project chart" onBack={goBack}>
      <div className="-mx-4 -mt-4 mb-4 shrink-0 border-b border-line bg-surface px-4 py-3"><SearchField value={query} onChange={setQuery} placeholder="Search activities"/></div>
      {activities.isStale ? <StaleBanner what="schedule"/> : null}
      {activities.isPending ? (<Spinner />) : data.length > 0 ? (<GanttChart activities={data}/>) : (<EmptyState title={query.trim() ? "No activities match your search" : "Nothing to chart"} description={query.trim() ? undefined : "Activities with planned dates will appear here as a timeline."}/>)}
    </Page>);
}
export default withProjectPermission(ProjectChart, "/tools/schedule/chart");
