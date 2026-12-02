import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { takeoffDocumentsApi, type TakeoffDocument, type UpdateDocumentInput } from "@/api/takeoff-documents";
import { useHasOrgPermission } from "@/hooks/use-organization";
import { takeoffKeys } from "./query-keys";

/** Reading documents needs take-off view; making and changing them needs take-off edit. Unknown means no. */
export function useDocumentAccess() {
  return { canView: useHasOrgPermission("takeoffs", "view"), canEdit: useHasOrgPermission("takeoffs", "edit") };
}

export function useTakeoffDocuments(takeoffId: string) {
  const { canView } = useDocumentAccess();
  const query = useQuery({
    queryKey: takeoffKeys.documents(takeoffId),
    queryFn: () => takeoffDocumentsApi.list(takeoffId),
    enabled: Boolean(takeoffId) && canView,
  });
  // a disabled query keeps its cache: never show it once access is gone
  return { ...query, data: canView ? query.data : undefined };
}

export function useTakeoffDocument(takeoffId: string, documentId: string) {
  const { canView } = useDocumentAccess();
  const query = useQuery({
    queryKey: takeoffKeys.document(takeoffId, documentId),
    queryFn: () => takeoffDocumentsApi.get(takeoffId, documentId),
    enabled: Boolean(takeoffId && documentId) && canView,
  });
  return { ...query, data: canView ? query.data : undefined };
}

/** The four writes on a take-off's documents. Each checks the permission before it calls. */
export function useDocumentWrites(takeoffId: string) {
  const qc = useQueryClient();
  const { canEdit } = useDocumentAccess();
  const guard = () => {
    if (!canEdit) throw new Error("You do not have permission to change this take-off's documents.");
  };
  const settle = (document?: TakeoffDocument) => {
    if (document) qc.setQueryData(takeoffKeys.document(takeoffId, document.id), document);
    return qc.invalidateQueries({ queryKey: takeoffKeys.documents(takeoffId), exact: true });
  };
  const create = useMutation({
    mutationFn: async (request: string) => {
      guard();
      return takeoffDocumentsApi.create(takeoffId, request);
    },
    onSuccess: settle,
  });
  const update = useMutation({
    mutationFn: async ({ documentId, ...body }: UpdateDocumentInput & { documentId: string }) => {
      guard();
      return takeoffDocumentsApi.update(takeoffId, documentId, body);
    },
    onSuccess: settle,
  });
  const refresh = useMutation({
    mutationFn: async (documentId: string) => {
      guard();
      return takeoffDocumentsApi.refresh(takeoffId, documentId);
    },
    onSuccess: settle,
  });
  const remove = useMutation({
    mutationFn: async (documentId: string) => {
      guard();
      await takeoffDocumentsApi.remove(takeoffId, documentId);
    },
    onSuccess: () => settle(),
  });
  return { create, update, refresh, remove };
}
