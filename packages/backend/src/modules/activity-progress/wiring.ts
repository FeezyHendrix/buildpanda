import type { Knex } from "knex";
import { activitiesRepository } from "../activities/repository.ts";
import { activitiesService } from "../activities/service.ts";
import { runProgressRecompute } from "../activities/progress-job.ts";
import { readEntryProgress } from "./reader.ts";
import { activityProgressRepository } from "./repository.ts";
import { activityProgressService } from "./service.ts";

const noon = (date: string) => `${date}T12:00:00.000Z`;

export function buildActivityProgress(db: Knex) {
  // Built without the manual-change hook: a change made here is recorded as
  // coming from the log, not as a person's edit.
  const activities = activitiesService(activitiesRepository(db), (projectId) => runProgressRecompute(db, { projectId }));
  return activityProgressService(activityProgressRepository(db), {
    readEntry: readEntryProgress,
    async applyPercent(projectId, activity, percent, logDate) {
      // The day work started or finished on site is the log's date.
      await activities.update(projectId, activity.id, {
        percentComplete: percent,
        ...(activity.status === "Planned" && percent > 0 ? { actualStartAt: noon(logDate) } : {}),
        ...(percent >= 100 && activity.status !== "Completed" ? { actualEndAt: noon(logDate) } : {}),
      });
    },
  });
}
