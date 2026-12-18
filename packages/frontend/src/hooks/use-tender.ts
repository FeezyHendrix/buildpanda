import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  tendersApi,
  type AddDocumentInput, type BidDecisionInput, type DocumentDetailsInput, type EstimateListArgs, type UpdateTenderInput,
} from "@/api/tenders";
import { useHasOrgPermission } from "@/hooks/use-organization";
import { proposalKeys } from "./query-keys-sales";

// React Query for the estimator's side of a proposal. Every read needs the
// proposals view permission, and each write names the action the server
// checks, so a control never offers what the server would refuse.

const DENIED = "You don't have permission to do that.";

export function useEstimates(args: EstimateListArgs) {
  const canView = useHasOrgPermission("proposals", "view");
  const query = useQuery({
    queryKey: proposalKeys.list(args),
    queryFn: () => tendersApi.list(args),
    enabled: canView,
    placeholderData: keepPreviousData,
  });
  return { ...query, data: canView ? query.data : undefined };
}

export function useTenderAttention(proposalId: string) {
  const canView = useHasOrgPermission("proposals", "view");
  const query = useQuery({
    queryKey: proposalKeys.attention(proposalId),
    queryFn: () => tendersApi.attention(proposalId),
    enabled: Boolean(proposalId) && canView,
  });
  return { ...query, data: canView ? query.data : undefined };
}

export function useTenderDocuments(proposalId: string) {
  const canView = useHasOrgPermission("proposals", "view");
  const query = useQuery({
    queryKey: proposalKeys.plans(proposalId),
    queryFn: () => tendersApi.documents(proposalId),
    enabled: Boolean(proposalId) && canView,
  });
  return { ...query, data: canView ? query.data : undefined };
}

export function useTenderBasis(proposalId: string) {
  const canView = useHasOrgPermission("proposals", "view");
  const query = useQuery({
    queryKey: proposalKeys.basis(proposalId),
    queryFn: () => tendersApi.basis(proposalId),
    enabled: Boolean(proposalId) && canView,
  });
  return { ...query, data: canView ? query.data : undefined };
}

/** Everything on one estimate reads from its detail key, so one invalidation refreshes the page; the list follows. */
function useRefreshEstimate(proposalId: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: proposalKeys.detail(proposalId) });
    void qc.invalidateQueries({ queryKey: [...proposalKeys.all, "list"] });
  };
}

export function useUpdateTender(proposalId: string) {
  const allowed = useHasOrgPermission("proposals", "update");
  const refresh = useRefreshEstimate(proposalId);
  return useMutation({
    mutationFn: (body: UpdateTenderInput) => {
      if (!allowed) throw new Error(DENIED);
      return tendersApi.update(proposalId, body);
    },
    onSuccess: refresh,
  });
}

export function useBidDecision(proposalId: string) {
  // deciding to pursue is what opens priced work, so it needs the same right as opening an estimate
  const allowed = useHasOrgPermission("proposals", "create");
  const refresh = useRefreshEstimate(proposalId);
  return useMutation({
    mutationFn: (body: BidDecisionInput) => {
      if (!allowed) throw new Error(DENIED);
      return tendersApi.decide(proposalId, body);
    },
    onSuccess: refresh,
  });
}

export function useConfirmBasis(proposalId: string) {
  const allowed = useHasOrgPermission("proposals", "update");
  const refresh = useRefreshEstimate(proposalId);
  return useMutation({
    mutationFn: (body: { note?: string }) => {
      if (!allowed) throw new Error(DENIED);
      return tendersApi.confirmBasis(proposalId, body);
    },
    onSuccess: refresh,
  });
}

export function useAddDocument(proposalId: string) {
  const allowed = useHasOrgPermission("proposals", "update");
  const refresh = useRefreshEstimate(proposalId);
  return useMutation({
    mutationFn: (body: AddDocumentInput) => {
      if (!allowed) throw new Error(DENIED);
      return tendersApi.addDocument(proposalId, body);
    },
    onSuccess: refresh,
  });
}

export function useUpdateDocument(proposalId: string) {
  const allowed = useHasOrgPermission("proposals", "update");
  const refresh = useRefreshEstimate(proposalId);
  return useMutation({
    mutationFn: ({ planId, ...body }: DocumentDetailsInput & { planId: string }) => {
      if (!allowed) throw new Error(DENIED);
      return tendersApi.updateDocument(proposalId, planId, body);
    },
    onSuccess: refresh,
  });
}
