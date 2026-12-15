import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { takeoffsApi, type CreateTakeoffInput, type TakeoffFolder, type UpdateTakeoffInput } from "@/api/takeoffs";
import type { AddPlanInput, UpdatePlanInput } from "@/api/proposals";
import { useHasOrgPermission } from "@/hooks/use-organization";
import { takeoffKeys } from "./query-keys";

const RUNNING = new Set(["uploading", "generating"]);

/** What the person may do in Measure, from the server's permission map. Unknown means no. */
export function useTakeoffAccess() {
  const canView = useHasOrgPermission("takeoffs", "view");
  const canMeasure = useHasOrgPermission("takeoffs", "measure");
  const canApply = useHasOrgPermission("takeoffs", "apply");
  const canUpdateProposals = useHasOrgPermission("proposals", "update");
  // linking is a take-off action and a sales action: both are needed
  return { canView, canMeasure, canDelete: canApply, canLink: canApply && canUpdateProposals };
}

export function useTakeoffs() {
  const { canView } = useTakeoffAccess();
  const query = useQuery({ queryKey: takeoffKeys.list(), queryFn: takeoffsApi.list, enabled: canView });
  // a disabled query keeps its cache: never show it once access is gone
  return { ...query, data: canView ? query.data : undefined };
}

export function useTakeoffFolder(id: string) {
  const { canView } = useTakeoffAccess();
  const query = useQuery({
    queryKey: takeoffKeys.folder(id),
    queryFn: () => takeoffsApi.folder(id),
    enabled: Boolean(id) && canView,
    // a running take-off is polled until it settles; an idle folder never polls
    refetchInterval: (q) => ((q.state.data as TakeoffFolder | undefined)?.sessions.some((s) => RUNNING.has(s.status)) ? 4000 : false),
  });
  return { ...query, data: canView ? query.data : undefined };
}

function useMeasureGuard() {
  const { canMeasure } = useTakeoffAccess();
  return () => {
    if (!canMeasure) throw new Error("You do not have permission to measure take-offs.");
  };
}

export function useCreateTakeoff() {
  const qc = useQueryClient();
  const guard = useMeasureGuard();
  return useMutation({
    mutationFn: async (input: CreateTakeoffInput) => {
      guard();
      return takeoffsApi.create(input);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: takeoffKeys.list() }),
  });
}

export function useUpdateTakeoff(id: string) {
  const qc = useQueryClient();
  const guard = useMeasureGuard();
  return useMutation({
    mutationFn: async (input: UpdateTakeoffInput) => {
      guard();
      return takeoffsApi.update(id, input);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: takeoffKeys.all }),
  });
}

/** The three drawing writes of one folder; each refreshes the folder and the list counts. */
export function useTakeoffDrawingWrites(id: string) {
  const qc = useQueryClient();
  const guard = useMeasureGuard();
  const onSuccess = () => qc.invalidateQueries({ queryKey: takeoffKeys.all });
  const add = useMutation({
    mutationFn: async (input: AddPlanInput) => {
      guard();
      return takeoffsApi.addDrawing(id, input);
    },
    onSuccess,
  });
  const update = useMutation({
    mutationFn: async ({ planId, ...input }: UpdatePlanInput & { planId: string }) => {
      guard();
      return takeoffsApi.updateDrawing(id, planId, input);
    },
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: async (planId: string) => {
      guard();
      return takeoffsApi.removeDrawing(id, planId);
    },
    onSuccess,
  });
  return { add, update, remove };
}

export function useLinkTakeoffProposal(id: string) {
  const qc = useQueryClient();
  const { canLink } = useTakeoffAccess();
  return useMutation({
    mutationFn: async (proposalId: string) => {
      if (!canLink) throw new Error("You do not have permission to link a take-off to a proposal.");
      return takeoffsApi.linkProposal(id, proposalId);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: takeoffKeys.all }),
  });
}

export function useDeleteTakeoff(id: string) {
  const qc = useQueryClient();
  const { canDelete } = useTakeoffAccess();
  return useMutation({
    mutationFn: async () => {
      if (!canDelete) throw new Error("You do not have permission to delete a take-off.");
      return takeoffsApi.remove(id);
    },
    onSuccess: () => {
      // the folder is gone: drop its cache so nothing can show it again
      qc.removeQueries({ queryKey: takeoffKeys.folder(id) });
      qc.removeQueries({ queryKey: takeoffKeys.documents(id) });
      return qc.invalidateQueries({ queryKey: takeoffKeys.list() });
    },
  });
}

export function useUnlinkTakeoffProposal(id: string) {
  const qc = useQueryClient();
  const { canLink } = useTakeoffAccess();
  return useMutation({
    mutationFn: async () => {
      if (!canLink) throw new Error("You do not have permission to unlink a take-off from a proposal.");
      return takeoffsApi.unlinkProposal(id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: takeoffKeys.all }),
  });
}
