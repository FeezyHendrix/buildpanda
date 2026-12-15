import type { FilesService } from "./service.ts";
import type { FileAttachment } from "./access-types.ts";
export async function attachmentNames(files: Pick<FilesService, "findRows"> | undefined, projectId: string, ids: string[]): Promise<Map<string, FileAttachment>> {
  const rows = files ? await files.findRows([...new Set(ids)]) : [];
  return new Map(rows.filter((file) => file.project_id === projectId).map((file) => [file.id, { fileId: file.id, fileName: file.file_name }]));
}
