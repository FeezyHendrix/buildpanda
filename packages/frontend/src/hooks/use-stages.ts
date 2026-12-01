import { useProtectedProjectQuery } from "./use-project-action";
import { useProtectedProjectMutation } from "./use-project-mutation";
import { useQueryClient } from "@tanstack/react-query";
import {
  stagesApi,
  type ScheduleOfValueLineInput,
  type StageInput,
  type StageScheduleOfValue,
  type StageValueSummary,
  type UpdateScheduleProgressInput,
} from "@/api/stages";
import { progressApi } from "@/api/progress";
import { stageKeys } from "./query-keys";

export type {
  StageInput,
  ScheduleOfValueLineInput,
  StageScheduleOfValue,
  StageValueSummary,
  UpdateScheduleProgressInput,
};

export function useStages(projectId: string | undefined, buildingId?: string) {
  return useProtectedProjectQuery(projectId, "stagesRead", {
    queryKey: stageKeys.list(projectId ?? "__none__", buildingId),
    queryFn: () => stagesApi.list(projectId!, buildingId),
    enabled: Boolean(projectId),
  });
}

/** Overall construction progress, worked out on the server from the stages. */
export function useProjectProgress(projectId: string | undefined, buildingId?: string) {
  return useProtectedProjectQuery(projectId, "stagesRead", {
    queryKey: stageKeys.progress(projectId ?? "__none__", buildingId),
    queryFn: () => progressApi.get(projectId!, buildingId),
    enabled: Boolean(projectId),
  });
}

/** Stage values against the contract sum — what is allocated and what is left. */
export function useStageValueSummary(projectId: string | undefined) {
  return useProtectedProjectQuery(projectId, "stagesRead", {
    queryKey: stageKeys.valueSummary(projectId ?? "__none__"),
    queryFn: () => stagesApi.valueSummary(projectId!),
    enabled: Boolean(projectId),
  });
}

export function useCreateStage() {
  const queryClient = useQueryClient();
  return useProtectedProjectMutation("stagesManage", {
    mutationFn: ({ projectId, ...body }: StageInput & { projectId: string }) =>
      stagesApi.create(projectId, body),
    onSuccess: (_data, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: stageKeys.all(projectId) });
    },
  });
}

export function useUpdateStage() {
  const queryClient = useQueryClient();
  return useProtectedProjectMutation("stagesManage", {
    mutationFn: ({
      projectId,
      stageId,
      ...body
    }: Partial<StageInput> & { projectId: string; stageId: string }) =>
      stagesApi.update(projectId, stageId, body),
    onSuccess: (_data, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: stageKeys.all(projectId) });
    },
  });
}

export function useDeleteStage() {
  const queryClient = useQueryClient();
  return useProtectedProjectMutation("stagesManage", {
    mutationFn: ({ projectId, stageId }: { projectId: string; stageId: string }) =>
      stagesApi.remove(projectId, stageId),
    onSuccess: (_data, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: stageKeys.all(projectId) });
    },
  });
}

export function useReorderStages() {
  const queryClient = useQueryClient();
  return useProtectedProjectMutation("stagesManage", {
    mutationFn: ({ projectId, stageIds, buildingPhaseId, buildingId }: { projectId: string; stageIds: string[]; buildingPhaseId?: string; buildingId?: string }) =>
      stagesApi.reorder(projectId, stageIds, buildingPhaseId, buildingId),
    onSuccess: (_data, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: stageKeys.all(projectId) });
    },
  });
}

export function useScheduleOfValues(
  projectId: string | undefined,
  stageId: string | undefined,
) {
  return useProtectedProjectQuery(projectId, "stagesRead", {
    queryKey: stageKeys.scheduleOfValues(projectId ?? "__none__", stageId),
    queryFn: () => stagesApi.scheduleOfValues(projectId!, stageId!),
    enabled: Boolean(projectId && stageId),
  });
}

/** Every stage's schedule of values in one request — for list views, so a table doesn't fetch per row. */
export function useProjectScheduleOfValues(projectId: string | undefined) {
  return useProtectedProjectQuery(projectId, "stagesRead", {
    queryKey: stageKeys.projectScheduleOfValues(projectId ?? "__none__"),
    queryFn: () => stagesApi.projectScheduleOfValues(projectId!),
    enabled: Boolean(projectId),
  });
}

export function useReplaceScheduleOfValues() {
  const queryClient = useQueryClient();
  return useProtectedProjectMutation("stagesManage", {
    mutationFn: ({
      projectId,
      stageId,
      lines,
    }: {
      projectId: string;
      stageId: string;
      lines: ScheduleOfValueLineInput[];
    }) => stagesApi.replaceScheduleOfValues(projectId, stageId, lines),
    onSuccess: (_data, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: stageKeys.all(projectId) });
    },
  });
}

export function useUpdateScheduleProgress() {
  const queryClient = useQueryClient();
  return useProtectedProjectMutation("financeManage", {
    mutationFn: ({ projectId, ...input }: UpdateScheduleProgressInput & { projectId: string }) =>
      stagesApi.updateScheduleProgress(projectId, input),
    onSuccess: (_data, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: stageKeys.all(projectId) });
    },
  });
}
