import { useActivityProgressHistory } from "@/hooks/use-activity-progress";
import { ProgressEventRow } from "@/pages/project/settings/activity-progress-card";

/** Why the activity stands where it does: each change to its % and where it came from. */
export function ActivityProgressHistory({ projectId, activityId }: { projectId: string; activityId: string }) {
  const { data: events = [] } = useActivityProgressHistory(projectId, activityId);
  if (events.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-medium text-[#1E1E1E]">Progress record</p>
      <ul className="max-h-48 divide-y divide-[#F0F0F0] overflow-y-auto border border-line-hair px-3">
        {events.map((event) => <ProgressEventRow key={event.id} event={event} showActivity={false} />)}
      </ul>
    </div>
  );
}

ActivityProgressHistory.displayName = "ActivityProgressHistory";
