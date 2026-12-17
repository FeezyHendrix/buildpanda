import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { activityProgressApi, type ProgressMethod } from "@/api/activity-progress";
import { useProjectAccess } from "@/hooks/use-participants";
import { canResourceAction } from "@/lib/project-types";
import { activityProgressKeys } from "./query-keys";

function useScheduleAccess(projectId: string) {
  const { data: access, isError } = useProjectAccess(projectId);
  const ok = (action: string) => !isError && Boolean(access && canResourceAction(access, "schedule", action));
  return { canView: ok("view"), canManage: ok("manage") };
}

export function useActivityProgress(projectId: string) {
  const { canView } = useScheduleAccess(projectId);
  const query = useQuery({
    queryKey: activityProgressKeys.all(projectId),
    queryFn: () => activityProgressApi.get(projectId),
    enabled: Boolean(projectId) && canView,
  });
  return { ...query, data: canView ? query.data : undefined };
}

export function useActivityProgressHistory(projectId: string, activityId: string | null) {
  const { canView } = useScheduleAccess(projectId);
  const query = useQuery({
    queryKey: activityProgressKeys.history(projectId, activityId ?? ""),
    queryFn: () => activityProgressApi.history(projectId, activityId!),
    enabled: Boolean(projectId && activityId) && canView,
  });
  return { ...query, data: canView ? query.data : undefined };
}

export function useSetProgressMethod(projectId: string) {
  const queryClient = useQueryClient();
  const { canManage } = useScheduleAccess(projectId);
  return useMutation({
    mutationFn: (method: ProgressMethod) => {
      if (!canManage) throw new Error("You do not have permission to change how progress is read.");
      return activityProgressApi.setMethod(projectId, method);
    },
    onSuccess: (data) => queryClient.setQueryData(activityProgressKeys.all(projectId), data),
  });
}
