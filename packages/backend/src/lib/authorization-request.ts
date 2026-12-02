import type { FastifyRequest } from "fastify";
export type AuthorizationRequest = Pick<FastifyRequest, "requireAuth" | "requireProjectAccess" | "requireProjectPermission" | "orgRoles" | "orgPermissions" | "projectRoles" | "projectSectionPermissions" | "projectGrants">;
