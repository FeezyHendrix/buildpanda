import { useState } from "react";
import { Button } from "@/components/atoms/button";
import { filesApi } from "@/api/files";
import { useProjectAction } from "@/hooks/use-project-action";
import type { ProjectAction } from "@/lib/project-actions";
import { toast } from "@/lib/toast";
export interface StoredAttachment { fileId: string; fileName: string }
export function StoredAttachments({ projectId, files, action }: { projectId: string; files?: StoredAttachment[]; action: ProjectAction }) {
  const access = useProjectAction(projectId, action), [opening, setOpening] = useState<string | null>(null);
  if (!access.allowed || !files?.length) return null;
  async function open(file: StoredAttachment) {
    let popup: Window | null = null;
    try {
      const current = access.capture(projectId, action); current();
      popup = window.open("", "_blank"); if (popup) popup.opener = null;
      setOpening(file.fileId);
      const url = await filesApi.resolveUrl(file.fileId); current();
      if (popup) popup.location.assign(url);
    } catch { popup?.close(); toast("This file is unavailable with your current access.", "error"); }
    finally { setOpening(null); }
  }
  return <div className="flex flex-wrap gap-2">{files.map((file) => <Button key={file.fileId} type="button" variant="ghost" size="sm" loading={opening === file.fileId} onClick={() => void open(file)}>{file.fileName}</Button>)}</div>;
}
StoredAttachments.displayName = "StoredAttachments";
