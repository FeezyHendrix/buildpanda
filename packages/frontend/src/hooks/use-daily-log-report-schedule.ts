import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { dailyLogReportScheduleApi, type SaveReportScheduleInput } from "@/api/daily-log-report-schedule";
import { useProjectAccess } from "@/hooks/use-participants";
import { canResourceAction } from "@/lib/project-types";
import { dailyLogReportScheduleKeys } from "./query-keys";

function useCanReport(projectId: string): boolean {
  const { data: access, isError } = useProjectAccess(projectId);
  return !isError && Boolean(access && canResourceAction(access, "dailyLog", "report"));
}

export function useDailyLogReportSchedule(projectId: string) {
  const canRead = useCanReport(projectId);
  const query = useQuery({
    queryKey: dailyLogReportScheduleKeys.detail(projectId),
    queryFn: () => dailyLogReportScheduleApi.get(projectId),
    enabled: Boolean(projectId) && canRead,
  });
  // A disabled query keeps its cache; never show it once access is gone.
  return { ...query, data: canRead ? query.data : undefined };
}

export function useSaveDailyLogReportSchedule(projectId: string) {
  const queryClient = useQueryClient();
  const canReport = useCanReport(projectId);
  return useMutation({
    mutationFn: (input: SaveReportScheduleInput) => {
      if (!canReport) throw new Error("You do not have permission to change the report schedule.");
      return dailyLogReportScheduleApi.save(projectId, input);
    },
    onSuccess: (view) => queryClient.setQueryData(dailyLogReportScheduleKeys.detail(projectId), view),
  });
}

export function useSendDailyLogReportNow(projectId: string) {
  const queryClient = useQueryClient();
  const canReport = useCanReport(projectId);
  return useMutation({
    mutationFn: () => {
      if (!canReport) throw new Error("You do not have permission to send the report.");
      return dailyLogReportScheduleApi.sendNow(projectId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: dailyLogReportScheduleKeys.detail(projectId) }),
  });
}
