import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { dailyLogRecordsApi, type EscalationStatus } from "@/api/daily-log-records";
import { useProjectAccess } from "@/hooks/use-participants";
import { canResourceAction } from "@/lib/project-types";
import { dailyLogKeys, dailyLogRecordKeys } from "./query-keys";

function useDailyLogAccess(projectId: string) {
  const { data: access, isError } = useProjectAccess(projectId);
  const ok = (action: string) => !isError && Boolean(access && canResourceAction(access, "dailyLog", action));
  return { canView: ok("view"), canCreate: ok("create") };
}

export function useEscalations(projectId: string, status?: EscalationStatus) {
  const { canView } = useDailyLogAccess(projectId);
  const query = useQuery({
    queryKey: dailyLogRecordKeys.escalations(projectId, status),
    queryFn: () => dailyLogRecordsApi.escalations(projectId, status),
    enabled: Boolean(projectId) && canView,
  });
  return { ...query, data: canView ? query.data : undefined };
}

/** Who an escalation can go to; fetched only once the writer starts one. */
export function useEscalationRecipients(projectId: string, wanted: boolean) {
  const { canCreate } = useDailyLogAccess(projectId);
  const query = useQuery({
    queryKey: dailyLogRecordKeys.recipients(projectId),
    queryFn: () => dailyLogRecordsApi.recipients(projectId),
    enabled: Boolean(projectId) && canCreate && wanted,
    staleTime: 5 * 60_000,
  });
  return { ...query, data: canCreate ? query.data : undefined };
}

export function useResolveEscalation(projectId: string) {
  const queryClient = useQueryClient();
  const { canView } = useDailyLogAccess(projectId);
  return useMutation({
    mutationFn: ({ escalationId, resolution }: { escalationId: string; resolution: string }) => {
      if (!canView) throw new Error("You do not have access to this project's daily log.");
      return dailyLogRecordsApi.resolve(projectId, escalationId, resolution);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: dailyLogRecordKeys.allEscalations(projectId) });
      queryClient.invalidateQueries({ queryKey: dailyLogKeys.all(projectId) });
    },
  });
}
