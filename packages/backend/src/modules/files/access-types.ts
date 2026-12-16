export interface FileReference { file_id: string; project_id: string | null; organization_id?: string | null; conversation?: boolean; member?: boolean; task?: boolean; assigned?: boolean; resource: string; action: string; created_by_id?: string | null; expense?: boolean }
export interface FileAttachment { fileId: string; fileName: string }

export const FILE_STAGING_PERMISSIONS = [["documents", "upload"], ["finances", "manage"], ["change-requests", "manage"], ["comments", "post"], ["updates", "post"], ["dailyLog", "create"], ["materials", "request"]] as const;
