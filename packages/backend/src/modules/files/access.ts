import { mapAllows } from "../../lib/permissions.ts";
import { FILE_STAGING_PERMISSIONS, type FileReference } from "./access-types.ts";
import { canRequestProjectPermission } from "../../lib/authorization.ts";
import { canProjectPermission } from "../../lib/authorization.ts";
import type { AuthorizationRequest } from "../../lib/authorization-request.ts";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../lib/errors.ts";
import type { UploadedFileRow } from "./types.ts";
import type { FilesRepository } from "./repository.ts";
import type { fileAccessRepository } from "./access-repository.ts";
const MAX_PROOF = 10 * 1024 * 1024;
export const FINANCE_IMAGE_TYPES = ["image/jpeg", "image/png"] as const;
export async function requireFileRead(request: AuthorizationRequest, file: UploadedFileRow, access: ReturnType<typeof fileAccessRepository>, knownReferences?: FileReference[]) {
  const user = request.requireAuth(), references = knownReferences ?? await access.references([file.id], user.id);
  for (const ref of references) {
    if (ref.project_id !== file.project_id || (ref.conversation && !ref.member)) continue;
    if (!ref.project_id) {
      if (ref.organization_id && request.orgRoles.has(ref.organization_id) && mapAllows(request.orgPermissions.get(ref.organization_id) ?? new Map(), ref.resource, ref.action)) return;
      continue;
    }
    try {
      const project = await request.requireProjectPermission(ref.project_id, ref.resource, ref.action);
      if (ref.expense && ref.created_by_id !== user.id && !canProjectPermission({ id: project.id, ownerId: project.owner_id, organizationId: project.organization_id }, { ...request, userId: user.id }, "finances", "viewAllExpenses")) continue;
      if (ref.task && ref.created_by_id !== user.id && !ref.assigned && !canRequestProjectPermission(request, project, "tasks", "viewAll")) continue;
      return;
    } catch (error) { if (!(error instanceof ForbiddenError || error instanceof NotFoundError)) throw error; }
  }
  if (references.length) throw new ForbiddenError("You cannot read the record that contains this file.");
  if (file.project_id) { const project = await request.requireProjectAccess(file.project_id); if (!FILE_STAGING_PERMISSIONS.some(([resource, action]) => canRequestProjectPermission(request, project, resource, action))) throw new ForbiddenError(); if (file.owner_id !== user.id) throw new ForbiddenError("This unpublished file belongs to another user."); }
  else if (file.owner_id !== user.id) throw new ForbiddenError();
}
export async function requireFileAttachments(request: AuthorizationRequest, projectId: string, ids: (string | null | undefined)[], files: FilesRepository, access: ReturnType<typeof fileAccessRepository>, types?: readonly string[], maxBytes = MAX_PROOF) {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length > 50) throw new BadRequestError("Attach at most 50 files to a record.");
  const rows = await files.findByIds(unique);
  if (rows.length !== unique.length) throw new NotFoundError("Attachment");
  const references = await access.references(unique, request.requireAuth().id);
  for (const file of rows) {
    if (file.project_id !== projectId) throw new ForbiddenError("The attachment belongs to another project.");
    await requireFileRead(request, file, access, references.filter((ref) => ref.file_id === file.id));
    if (Number(file.size_bytes) > maxBytes || (types && !types.includes(file.mime_type))) throw new BadRequestError(`This attachment must use an accepted file type and be ${Math.round(maxBytes / 1024 / 1024)}MB or smaller.`);
  }
}
