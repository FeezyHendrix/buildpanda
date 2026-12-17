import type { ProgressEvent, ProgressMethod, ProgressSource } from "@/api/activity-progress";
import { RadioCard } from "@/components/atoms/radio-card";
import { Spinner } from "@/components/atoms/spinner";
import { QueryError } from "@/components/molecules/query-error";
import { useActivityProgress, useSetProgressMethod } from "@/hooks/use-activity-progress";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { SettingsCard } from "./settings-tabs";

const METHODS: { value: ProgressMethod; title: string; description: string }[] = [
  {
    value: "ai_log",
    title: "Panda AI reads the daily log",
    description: "Panda AI reads each entry, such as \"blockwork about 60% done\" or \"laid 20 m2 today\", and updates the activity it names.",
  },
  {
    value: "quantity",
    title: "Quantity done against planned",
    description: "Quantities logged against an activity, and those Panda AI reads from entries, add up against its planned quantity.",
  },
  {
    value: "hours",
    title: "Hours logged against planned",
    description: "Labour hours logged against an activity count against its planned hours. This measures effort, not work in place.",
  },
];

export const SOURCE_LABEL: Record<ProgressSource, string> = {
  panda_ai: "Panda AI, from the daily log",
  quantity: "Quantity logged",
  hours: "Hours logged",
  manual: "Edited by hand",
};

function day(date: string): string {
  return new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function ProgressEventRow({ event, showActivity = true }: { event: ProgressEvent; showActivity?: boolean }) {
  const who = event.actorName ? ` · ${event.actorName}` : "";
  return (
    <li className="flex flex-col gap-0.5 py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm text-[#1E1E1E]">
          {showActivity ? <span className="font-medium">{event.activityName ?? "Activity"} </span> : null}
          <span className="tabular-nums">{Math.round(event.percentBefore)}% to {Math.round(event.percentAfter)}%</span>
        </span>
        <span className="text-xs text-ink-muted">{day(event.logDate ?? event.createdAt)}</span>
      </div>
      <span className="text-xs text-ink-muted">{SOURCE_LABEL[event.source]}{who}</span>
      {event.evidence ? <q className="text-xs text-ink-subtle">{event.evidence}</q> : null}
    </li>
  );
}

ProgressEventRow.displayName = "ProgressEventRow";

/** How the daily logs set each activity's percentage on this project, and what they changed lately. */
export function ActivityProgressCard({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const { data, isPending, error, refetch } = useActivityProgress(projectId);
  const setMethod = useSetProgressMethod(projectId);

  function choose(method: ProgressMethod): void {
    if (!data || method === data.method) return;
    setMethod.mutate(method, {
      onSuccess: () => toast("Progress will be read this way from now on.", "success"),
      onError: (e) => toast(getApiErrorMessage(e, "Could not change how progress is read."), "error"),
    });
  }

  if (error) return <QueryError error={error} retry={refetch} noun="activity progress" />;
  const selected = setMethod.isPending ? setMethod.variables : data?.method;

  return (
    <SettingsCard
      title="Activity progress from daily logs"
      description="Each activity's percentage updates from the daily logs as they are written. Every change is kept with the log it came from, and a manager can still correct any activity by hand."
    >
      {isPending || !data ? (
        <div className="flex justify-center py-8"><Spinner size="md" /></div>
      ) : (
        <>
          <div role="radiogroup" aria-label="How progress is read" className="mt-6 flex flex-col gap-2">
            {METHODS.map((m) => (
              <RadioCard
                key={m.value}
                variant="square"
                title={m.title}
                description={m.description}
                selected={selected === m.value}
                disabled={!canManage || setMethod.isPending}
                onClick={() => choose(m.value)}
              />
            ))}
          </div>
          <div className="mt-6 border-t border-[#F0F0F0] pt-4">
            <h3 className="text-sm font-semibold text-[#1E1E1E]">Latest changes</h3>
            {data.events.length === 0 ? (
              <p className="py-3 text-xs text-ink-muted">No activity has been updated from the logs yet.</p>
            ) : (
              <ul className="divide-y divide-[#F0F0F0]">
                {data.events.map((event) => <ProgressEventRow key={event.id} event={event} />)}
              </ul>
            )}
          </div>
        </>
      )}
    </SettingsCard>
  );
}

ActivityProgressCard.displayName = "ActivityProgressCard";
