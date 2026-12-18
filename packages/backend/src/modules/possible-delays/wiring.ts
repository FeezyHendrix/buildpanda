import type { Knex } from "knex";
import type { QueueManager } from "../../lib/queue/index.ts";
import { projectPeopleWith } from "../access-context/people-with-permission.ts";
import { buildActivityServices } from "../activities/wiring.ts";
import { notificationsRepository } from "../notifications/repository.ts";
import { notificationsService } from "../notifications/service.ts";
import { readEntryDelays } from "./reader.ts";
import { possibleDelaysRepository } from "./repository.ts";
import { possibleDelaysService } from "./service.ts";

export function buildPossibleDelays(db: Knex, queue?: Pick<QueueManager, "enqueue">) {
  const notifications = notificationsService(notificationsRepository(db), queue);
  return possibleDelaysService(possibleDelaysRepository(db), {
    read: readEntryDelays,
    async notifyManagers(projectId, notice) {
      for (const person of await projectPeopleWith(db, projectId, "schedule", "manage")) {
        await notifications.notify(person.id, "possible_delay_found", {
          ...notice,
          projectId,
          ctaUrl: `/project/${projectId}/schedules/daily-log`,
        }).catch(() => undefined);
      }
    },
    raiseDelay: (projectId, activityId, input, actor) => buildActivityServices(db, queue).delays.raise(projectId, activityId, input, actor),
  });
}
