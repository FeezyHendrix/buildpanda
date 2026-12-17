import type { Knex } from "knex";
import type { QueueManager } from "../../lib/queue/index.ts";
import type { ActivityProgressJobData } from "./types.ts";
import { buildActivityProgress } from "./wiring.ts";

export const ACTIVITY_PROGRESS_QUEUE = "activity-progress-from-logs";

export async function runActivityProgress(db: Knex, data: ActivityProgressJobData): Promise<void> {
  await buildActivityProgress(db).fromLog(data);
}

/** One job per entry, and one per activity and day, so quick edits fold into one reading. */
export function enqueueActivityProgress(queue: Pick<QueueManager, "enqueue"> | undefined, db: Knex, data: ActivityProgressJobData): Promise<void> {
  if (!queue) return runActivityProgress(db, data);
  const jobId = data.entryId ? `progress-entry-${data.entryId}` : `progress-link-${data.projectId}-${data.activityId}-${data.logDate}`;
  return queue.enqueue(ACTIVITY_PROGRESS_QUEUE, "read", data, { jobId });
}

export function registerActivityProgressWorker(db: Knex, manager: QueueManager): void {
  manager.registerProcessor<ActivityProgressJobData>(ACTIVITY_PROGRESS_QUEUE, (data) => runActivityProgress(db, data));
}
