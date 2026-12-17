import { assertTaskBoardAccess, canSeeFullTaskBoard } from "../tasks/access.ts";
import { expenseReaderId } from "../transactions/access.ts";
import type { AuthorizationRequest } from "../../lib/authorization-request.ts";
import { assertOrganizationPermission, canProjectPermission } from "../../lib/authorization.ts";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../lib/errors.ts";
import type { FilesRepository } from "./repository.ts";
import { requireConversationPermission } from "../messaging/permission.ts";
import type { FileAccessRepository } from "./access-repository.ts";
import type { UploadedFileRow } from "./types.ts";
import type { FilesService } from "./service.ts";

export { FILE_STAGING_PERMISSIONS as STAGING_PERMISSIONS } from "@buildpanda/rich-content/access";
import { FILE_STAGING_PERMISSIONS as STAGING_PERMISSIONS } from "@buildpanda/rich-content/access";

export async function requireFileStaging(request: AuthorizationRequest, projectId: string) {
  const project = await request.requireProjectAccess(projectId);
  const context = { userId: request.requireAuth().id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships,
    projectRoles: request.projectRoles, orgPermissions: request.orgPermissions,
    projectSectionPermissions: request.projectSectionPermissions, projectGrants: request.projectGrants };
  if (!STAGING_PERMISSIONS.some(([resource, action]) => canProjectPermission(
    { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id }, context, resource, action,
  ))) throw new ForbiddenError("Your role does not allow staging files for this project.");
}

export async function requireFileAttachment(request: AuthorizationRequest, projectId: string, fileId: string | null | undefined, files: FilesService, access: FileAccessRepository) {
  if (!fileId) return;
  const file = await files.findRow(fileId);
  if (!file) throw new NotFoundError("File");
  if (file.project_id && file.project_id !== projectId) throw new ForbiddenError("The file belongs to another project.");
  await requireFileRead(request, file, access);
}

export async function requireFileRead(request: AuthorizationRequest, file: UploadedFileRow, repository: FileAccessRepository) {
  const userId = request.requireAuth().id;
  // Sequential: the repository may run on a transaction, whose one connection cannot run queries concurrently.
  const references = await repository.projectReferences(file.id, userId, file.project_id ?? undefined);
  const conversations = await repository.messageReferences(file.id, userId);
  const organizations = await repository.organizationReferences(file.id);
  for (const reference of references) {
    if (!reference.project_id) continue;
    if (file.project_id && reference.project_id !== file.project_id) continue;
    try {
      const project = await request.requireProjectPermission(reference.project_id, reference.resource, reference.action);
      if (reference.update_is_draft) await request.requireProjectPermission(reference.project_id, "updates", "post");
      if (reference.task_id) {
        assertTaskBoardAccess(request, project);
        if (!canSeeFullTaskBoard(request, project) && !reference.task_assigned && reference.task_created_by_id !== userId) continue;
      }
      if (reference.expense_id && expenseReaderId(request, project) && reference.expense_created_by_id !== userId) continue;
      // Shared RFI readers cannot open internal records or proposed responses.
      if (reference.resource === "rfis" && (reference.visibility !== "shared" || reference.is_proposed_response) && project.owner_id !== userId &&
        (!project.organization_id || !request.orgRoles.has(project.organization_id))) continue;
      return;
    } catch (error) { if (!(error instanceof ForbiddenError || error instanceof NotFoundError)) throw error; }
  }
  for (const reference of organizations) {
    try {
      if (file.project_id) {
        const project = await request.requireProjectAccess(file.project_id);
        if (project.organization_id !== reference.organizationId) continue;
      }
      assertOrganizationPermission(reference.organizationId, { userId, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships, orgPermissions: request.orgPermissions }, reference.resource, reference.action);
      return;
    } catch (error) { if (!(error instanceof ForbiddenError || error instanceof NotFoundError)) throw error; }
  }
  for (const channel of conversations) {
    if (!channel.memberId || (file.project_id && channel.projectId !== file.project_id)) continue;
    try { await requireConversationPermission(request, channel, "view"); return; }
    catch (error) { if (!(error instanceof ForbiddenError || error instanceof NotFoundError)) throw error; }
  }
  // A staged original has not acquired the visibility of a published record.
  if (references.length === 0 && conversations.length === 0 && organizations.length === 0 && file.owner_id === userId) {
    if (file.project_id) await requireFileStaging(request, file.project_id);
    return;
  }
  throw new ForbiddenError("You do not have permission to view the record containing this file.");
}

const MAX_PROOF = 10 * 1024 * 1024;
export const FINANCE_IMAGE_TYPES = ["image/jpeg", "image/png"] as const;

/** Several staged files joining one record: each must belong to the project, be readable by the caller, and fit the type and size the record accepts. */
export async function requireFileAttachments(request: AuthorizationRequest, projectId: string, ids: (string | null | undefined)[], files: Pick<FilesRepository, "findByIds">, access: FileAccessRepository, types?: readonly string[], maxBytes = MAX_PROOF) {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!unique.length) return;
  if (unique.length > 50) throw new BadRequestError("Attach at most 50 files to a record.");
  const rows = await files.findByIds(unique);
  if (rows.length !== unique.length) throw new NotFoundError("Attachment");
  for (const file of rows) {
    if (file.project_id !== projectId) throw new ForbiddenError("The attachment belongs to another project.");
    await requireFileRead(request, file, access);
    if (Number(file.size_bytes) > maxBytes || (types && !types.includes(file.mime_type))) throw new BadRequestError(`This attachment must use an accepted file type and be ${Math.round(maxBytes / 1024 / 1024)}MB or smaller.`);
  }
}
