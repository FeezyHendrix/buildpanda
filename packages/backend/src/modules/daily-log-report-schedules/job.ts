import type { Knex } from "knex";
import type { FastifyBaseLogger } from "fastify";
import type { QueueManager } from "../../lib/queue/index.ts";
import { buildReportSchedule } from "./wiring.ts";

export const DAILY_LOG_REPORT_SCHEDULE_QUEUE = "daily-log-report-schedule-sweep";

// Reports go out on the hour a manager picked; a 15-minute sweep sends them within that hour.
const SWEEP_INTERVAL_MS = 15 * 60 * 1_000;

export function registerDailyLogReportScheduleWorker(db: Knex, manager: QueueManager, log: FastifyBaseLogger): void {
  const { deliveries } = buildReportSchedule(db, log, manager);
  manager.startRepeating<{ _tick: number }>(
    DAILY_LOG_REPORT_SCHEDULE_QUEUE,
    SWEEP_INTERVAL_MS,
    async () => {
      const result = await deliveries.sweep();
      if (result.due > 0) log.info({ ...result, queue: DAILY_LOG_REPORT_SCHEDULE_QUEUE }, "Daily log report sweep");
    },
    { _tick: 0 },
  );
}
