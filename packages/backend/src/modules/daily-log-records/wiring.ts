import type { Knex } from "knex";
import type { QueueManager } from "../../lib/queue/index.ts";
import { projectPeopleWith } from "../access-context/people-with-permission.ts";
import { notificationsRepository } from "../notifications/repository.ts";
import { notificationsService } from "../notifications/service.ts";
import { dailyLogRecordsRepository } from "./repository.ts";
import { dailyLogRecordsService } from "./service.ts";

export function buildDailyLogRecords(db: Knex, queue?: Pick<QueueManager, "enqueue">) {
  const notifications = notificationsService(notificationsRepository(db), queue);
  const link = (projectId: string) => `/project/${projectId}/schedules/daily-log`;
  return dailyLogRecordsService(dailyLogRecordsRepository(db), {
    peopleWith: (projectId, resource, action) => projectPeopleWith(db, projectId, resource, action),
    notifyEscalation: (userId, notice) =>
      notifications.notify(userId, "daily_log_escalation", { ...notice, ctaUrl: link(notice.projectId) }),
    notifyResolved: (userId, notice) =>
      notifications.notify(userId, "daily_log_escalation_resolved", { ...notice, ctaUrl: link(notice.projectId) }),
  });
}
