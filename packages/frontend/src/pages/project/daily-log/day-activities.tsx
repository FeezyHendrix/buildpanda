import { useState } from "react";
import type { DailyLogDay } from "@/lib/project-types";
import { AddActivityHours } from "./add-activity-hours";

interface DayActivitiesProps {
  projectId: string;
  day: DailyLogDay;
  /** May log hours and quantities against activities (dailyLog create, schedule view). */
  canLog: boolean;
}

const amount = (hours: number, quantity: number | null | undefined) =>
  [hours > 0 ? `${hours} h` : null, quantity ? `${quantity} done` : null].filter(Boolean).join(" · ");

/**
 * The work the day's hours went on, activity by activity, and the form that
 * adds to it. Hours and quantities feed activity progress when the project
 * reads progress by hours or by quantity.
 */
export function DayActivities({ projectId, day, canLog }: DayActivitiesProps) {
  const [adding, setAdding] = useState(false);
  const canAdd = canLog && !day.voidedAt;
  if (day.activities.length === 0 && !canAdd) return null;

  return (
    <section className="border-t border-[#EEEEEE] px-6 py-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-grey-450">Work on activities</h4>
        {canAdd && !adding ? (
          <button type="button" onClick={() => setAdding(true)} className="text-xs font-semibold text-black-500 underline-offset-2 hover:underline">
            Log hours or quantity
          </button>
        ) : null}
      </div>
      {day.activities.length > 0 ? (
        <ul className="mt-1 flex flex-col gap-0.5">
          {day.activities.map((a) => (
            <li key={a.activityId} className="flex justify-between gap-3 text-caption-l">
              <span className="min-w-0 truncate text-black-500">{a.activityName}</span>
              <span className="shrink-0 tabular-nums text-grey-450">{amount(a.hoursLogged, a.quantityDone)}</span>
            </li>
          ))}
        </ul>
      ) : !adding ? (
        <p className="mt-1 text-caption-l text-grey-450">No hours logged against activities for this day.</p>
      ) : null}
      {adding ? (
        <>
          <AddActivityHours projectId={projectId} logDate={day.logDate} linkedIds={day.activities.map((a) => a.activityId)} />
          <button type="button" onClick={() => setAdding(false)} className="mt-2 text-xs font-semibold text-black-500 underline-offset-2 hover:underline">
            Done
          </button>
        </>
      ) : null}
    </section>
  );
}

DayActivities.displayName = "DayActivities";
