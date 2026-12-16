import { useProtectedProjectQuery } from "./use-project-action";
import { useProtectedProjectMutation } from "./use-project-mutation";
import { useQueryClient } from "@tanstack/react-query";
import { transactionsApi } from "@/api/transactions";
import { financeKeys, transactionKeys } from "./query-keys";
import type {
  CreateTransactionInput,
  UpdateTransactionInput,
  CreateCustomCategoryInput,
  TransactionListFilters,
} from "@/lib/project-types";

export function useTransactions(projectId: string, filters?: TransactionListFilters) {
  return useProtectedProjectQuery(projectId, "costRead", {
    queryKey: transactionKeys.list(projectId, filters),
    queryFn: () => transactionsApi.list(projectId, filters),
    enabled: Boolean(projectId),
  });
}

export function useTransactionAnalytics(projectId: string, filters?: TransactionListFilters) {
  return useProtectedProjectQuery(projectId, "costRead", {
    queryKey: [...transactionKeys.analytics(projectId), filters] as const,
    queryFn: () => transactionsApi.analytics(projectId, filters),
    enabled: Boolean(projectId),
  });
}

export function useTransactionCategories(projectId: string) {
  return useProtectedProjectQuery(projectId, "costRead", {
    queryKey: transactionKeys.categories(projectId),
    queryFn: () => transactionsApi.categories(projectId),
    enabled: Boolean(projectId),
  });
}

export function useCreateTransaction(projectId: string) {
  const qc = useQueryClient();
  return useProtectedProjectMutation("financeManage", {
    mutationFn: (body: CreateTransactionInput) => transactionsApi.create(projectId, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: transactionKeys.all(projectId) });
      qc.invalidateQueries({ queryKey: financeKeys.stageCosts(projectId) });
    },
  }, projectId);
}

export function useUpdateTransaction(projectId: string) {
  const qc = useQueryClient();
  return useProtectedProjectMutation("financeManage", {
    mutationFn: ({ transactionId, body }: { transactionId: string; body: UpdateTransactionInput }) =>
      transactionsApi.update(projectId, transactionId, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: transactionKeys.all(projectId) });
      qc.invalidateQueries({ queryKey: financeKeys.stageCosts(projectId) });
    },
  }, projectId);
}

export function useDeleteTransaction(projectId: string) {
  const qc = useQueryClient();
  return useProtectedProjectMutation("financeManage", {
    mutationFn: (transactionId: string) => transactionsApi.delete(projectId, transactionId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: transactionKeys.all(projectId) });
      qc.invalidateQueries({ queryKey: financeKeys.stageCosts(projectId) });
    },
  }, projectId);
}

export function useCreateTransactionCategory(projectId: string) {
  const qc = useQueryClient();
  return useProtectedProjectMutation("financeManage", {
    mutationFn: (body: CreateCustomCategoryInput) => transactionsApi.createCategory(projectId, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: transactionKeys.categories(projectId) });
    },
  }, projectId);
}

export function useDeleteTransactionCategory(projectId: string) {
  const qc = useQueryClient();
  return useProtectedProjectMutation("financeManage", {
    mutationFn: (categoryId: string) => transactionsApi.deleteCategory(projectId, categoryId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: transactionKeys.categories(projectId) });
      qc.invalidateQueries({ queryKey: transactionKeys.list(projectId) });
      qc.invalidateQueries({ queryKey: transactionKeys.analytics(projectId) });
    },
  }, projectId);
}

export function useExportTransactionsCsv() {
  return useProtectedProjectMutation("financeManage", {
    mutationFn: async ({ projectId, filters }: { projectId: string; filters?: TransactionListFilters }) => {
      const url = transactionsApi.getExportUrl(projectId, filters);
      window.open(url, "_blank");
    },
  });
}
