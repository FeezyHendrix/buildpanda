import type { Knex } from "knex";
import type { QueueManager } from "../../lib/queue/index.ts";
import { companyRolePermissions } from "../access-context/people-with-permission.ts";
import { notificationsRepository } from "../notifications/repository.ts";
import { notificationsService } from "../notifications/service.ts";
import { projectMembersRepository } from "./repository.ts";
import { projectMembersService } from "./service.ts";

/** The project members service with its notices: added, access changed, and taken off a project. */
export function buildProjectMembers(db: Knex, queue: Pick<QueueManager, "enqueue">, invalidateAccess: (userId: string) => Promise<void>) {
  const notifications = notificationsService(notificationsRepository(db), queue);
  const overview = (projectId: string) => `/project/${projectId}/overview`;
  return projectMembersService(projectMembersRepository(db), {
    invalidateAccess,
    rolePermissions: (userId, organizationId) => companyRolePermissions(db, userId, organizationId),
    notifyAdded: (userId, project, actorName) =>
      notifications.notify(userId, "team_member_added", {
        title: `${actorName} added you to ${project.name}`,
        body: "You can now open the project and work on it with what your role allows.",
        projectId: project.id,
        ctaUrl: overview(project.id),
      }),
    notifyAccessChanged: (userId, project, actorName) =>
      notifications.notify(userId, "project_access_changed", {
        title: `${actorName} changed what you can do on ${project.name}`,
        body: "Open the project to see the pages and actions you have now.",
        projectId: project.id,
        ctaUrl: overview(project.id),
      }),
    // No project link: they can no longer open it.
    notifyRemoved: (userId, project, actorName) =>
      notifications.notify(userId, "project_access_removed", {
        title: `${actorName} took you off ${project.name}`,
        body: "You stay in the company, but this project no longer shows for you. Records you made on it are kept.",
        ctaUrl: "/dashboard",
      }),
  });
}
