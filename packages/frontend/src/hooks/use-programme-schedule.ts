import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { programmeScheduleApi } from "@/api/programme-schedule";
import { activityKeys, projectKeys } from "@/hooks/query-keys";
import { useProjectAccess } from "@/hooks/use-participants";
import { canResourceAction } from "@/lib/project-types";

/** The programme's critical path, float and out-of-step activities, for people who can see the schedule. */
export function useProgrammeSchedule(projectId: string | undefined) {
  const { data: access, isError } = useProjectAccess(projectId);
  const canView = !isError && canResourceAction(access, "schedule", "view");
  const query = useQuery({
    queryKey: activityKeys.schedule(projectId ?? "__none__"),
    queryFn: () => programmeScheduleApi.get(projectId!),
    enabled: Boolean(projectId) && canView,
  });
  return { ...query, data: canView ? query.data : undefined };
}

/** Puts every activity where its links and constraint place it. */
export function useReschedule(projectId: string) {
  const queryClient = useQueryClient();
  const { data: access, isError } = useProjectAccess(projectId);
  const canManage = !isError && canResourceAction(access, "schedule", "manage");
  return useMutation({
    mutationFn: () => {
      if (!canManage) throw new Error("You do not have permission to change the programme.");
      return programmeScheduleApi.reschedule(projectId);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: activityKeys.all(projectId) }),
        queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) }),
      ]),
  });
}
