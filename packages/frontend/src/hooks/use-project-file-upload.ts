import { useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { filesApi } from "@/api/files";
import type { ProjectAction } from "@/lib/project-actions";
import { proofError } from "@/lib/photo-proof";
import { useProjectAction } from "./use-project-action";
export function useProjectFileUpload(projectId: string, action: ProjectAction, enabled = true) {
  const latest = useRef({ projectId, enabled }); latest.current = { projectId, enabled };
  const access = useProjectAction(projectId, action);
  const upload = useMutation({ mutationFn: async (files: File[]) => {
    const accessCheck = access.capture(projectId, action);
    const current = () => { if (!latest.current.enabled || latest.current.projectId !== projectId) throw new Error("This form closed or its project changed."); accessCheck(); };
    for (const file of files) { const problem = proofError(file); if (problem) throw new Error(problem); }
    current();
    const result = [];
    for (const file of files) { current(); const saved = await filesApi.upload(file, undefined, projectId); current(); result.push(saved.id); }
    current(); return result;
  } });
  return { ...upload, allowed: access.allowed };
}
