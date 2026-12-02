import { useMutation, useQueryClient } from "@tanstack/react-query";
import { buildingPhasesApi } from "@/api/building-phases";
import { stageKeys } from "./query-keys";
import { useProtectedProjectQuery, useProjectActionGuard } from "./use-project-action";
export function useBuildingPhases(projectId: string | undefined, buildingId?: string) {
  return useProtectedProjectQuery(projectId, "stagesRead", { queryKey: [...stageKeys.all(projectId ?? "__none__"), "building-phases", buildingId], queryFn: () => buildingPhasesApi.list(projectId!, buildingId) });
}
export function useCreateBuildingPhase() {
  const client = useQueryClient(), { guard } = useProjectActionGuard();
  return useMutation({ mutationFn: ({ projectId, ...input }: { projectId: string; name: string; buildingId?: string }) => { guard(projectId, "stagesManage"); return buildingPhasesApi.create(projectId, input); }, onSuccess: (_, { projectId }) => { void client.invalidateQueries({ queryKey: stageKeys.all(projectId) }); } });
}
export function useRenameBuildingPhase() {
  const client = useQueryClient(), { guard } = useProjectActionGuard();
  return useMutation({ mutationFn: ({ projectId, phaseId, name }: { projectId: string; phaseId: string; name: string }) => { guard(projectId, "stagesManage"); return buildingPhasesApi.rename(projectId, phaseId, name); }, onSuccess: (_, { projectId }) => { void client.invalidateQueries({ queryKey: stageKeys.all(projectId) }); } });
}
