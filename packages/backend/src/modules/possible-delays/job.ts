import type { Knex } from "knex";
import type { QueueManager } from "../../lib/queue/index.ts";
import type { PossibleDelaysJobData } from "./types.ts";
import { buildPossibleDelays } from "./wiring.ts";

export const POSSIBLE_DELAYS_QUEUE = "possible-delays-from-logs";

export async function runPossibleDelays(db: Knex, data: PossibleDelaysJobData, queue?: Pick<QueueManager, "enqueue">): Promise<void> {
  await buildPossibleDelays(db, queue).detect(data);
}

/** One reading per entry, in the background, so saving a log never waits on Panda AI. */
export function enqueuePossibleDelays(queue: Pick<QueueManager, "enqueue"> | undefined, db: Knex, data: PossibleDelaysJobData): Promise<void> {
  if (!queue) return runPossibleDelays(db, data);
  return queue.enqueue(POSSIBLE_DELAYS_QUEUE, "read", data, { jobId: `delays-entry-${data.entryId}` });
}

export function registerPossibleDelaysWorker(db: Knex, manager: QueueManager): void {
  manager.registerProcessor<PossibleDelaysJobData>(POSSIBLE_DELAYS_QUEUE, (data) => runPossibleDelays(db, data, manager));
}
