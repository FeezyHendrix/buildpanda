import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { possibleDelaysApi, type ConfirmDelayBody, type PossibleDelayStatus } from "@/api/possible-delays";
import { useProjectAccess } from "@/hooks/use-participants";
import { canResourceAction } from "@/lib/project-types";
import { activityKeys, possibleDelayKeys, projectKeys } from "./query-keys";

function useScheduleAccess(projectId: string) {
  const { data: access, isError } = useProjectAccess(projectId);
  const ok = (action: string) => !isError && Boolean(access && canResourceAction(access, "schedule", action));
  return { canView: ok("view"), canManage: ok("manage") };
}

export function usePossibleDelays(projectId: string, status?: PossibleDelayStatus) {
  const { canView } = useScheduleAccess(projectId);
  const query = useQuery({
    queryKey: possibleDelayKeys.list(projectId, status),
    queryFn: () => possibleDelaysApi.list(projectId, status),
    enabled: Boolean(projectId) && canView,
  });
  return { ...query, data: canView ? query.data : undefined };
}

function useDecide<T>(projectId: string, run: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  const { canManage } = useScheduleAccess(projectId);
  return useMutation({
    mutationFn: (input: T) => {
      if (!canManage) throw new Error("Only a schedule manager can decide on a possible delay.");
      return run(input);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: possibleDelayKeys.all(projectId) });
      // a confirmed delay moves the programme
      queryClient.invalidateQueries({ queryKey: activityKeys.all(projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
    },
  });
}

export function useConfirmPossibleDelay(projectId: string) {
  return useDecide(projectId, ({ id, body }: { id: string; body: ConfirmDelayBody }) => possibleDelaysApi.confirm(projectId, id, body));
}

export function useDismissPossibleDelay(projectId: string) {
  return useDecide(projectId, (id: string) => possibleDelaysApi.dismiss(projectId, id));
}
