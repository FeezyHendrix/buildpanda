import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useSession } from "@/stores/auth";
import { canResourceAction } from "@/lib/project-types";
import { notifyManager, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  participantsApi,
  type InviteParticipantInput,
  type UpdateParticipantInput,
  type ProjectInvitePreview,
} from "@/api/participants";

export type { ProjectInvitePreview };

export const participantKeys = {
  list: (projectId: string) => ["projects", projectId, "participants"] as const,
  access: (projectId: string) => ["projects", projectId, "access"] as const,
  myProjects: () => ["me", "projects"] as const,
  invite: (token: string) => ["project-invite", token] as const,
  catalog: () => ["permissions", "catalog"] as const,
};

export function usePermissionCatalog() {
  return useQuery({
    queryKey: participantKeys.catalog(),
    queryFn: () => participantsApi.getCatalog(),
    staleTime: Infinity,
    gcTime: 1000 * 60 * 60,
    refetchOnWindowFocus: false,
  });
}

/**
 * The caller's relationship + capabilities for a project (drives the UI).
 * Scoped to the current user and workspace; an invalid or expired snapshot
 * never grants access.
 */
/** The access query's exact cache key: scoped to the signed-in user and active workspace. */
export function useProjectAccessKey(projectId: string | undefined) {
  const { data: session } = useSession();
  const identity = `${session?.user.id ?? ""}:${session?.session.activeOrganizationId ?? ""}`;
  return [...participantKeys.access(projectId ?? "__none__"), identity];
}

/** True only when this caller's loaded access allows viewing `resource`; unknown or failed access denies. */
export function useCanViewResource(projectId: string | undefined | null, resource: string): boolean {
  const { data: access, isError } = useProjectAccess(projectId ?? undefined);
  return !isError && Boolean(access && canResourceAction(access, resource, "view"));
}

export function useProjectAccess(projectId: string | undefined) {
  const { data: session } = useSession();
  const identity = `${session?.user.id ?? ""}:${session?.session.activeOrganizationId ?? ""}`;
  const queryClient = useQueryClient();
  const key = useProjectAccessKey(projectId);
  const query = useQuery({ queryKey: key, queryFn: () => participantsApi.getAccess(projectId!), enabled: Boolean(projectId && session?.user.id), staleTime: 5 * 60_000, gcTime: 60 * 60_000 });
  // Only "updated" means data changed. Every useQuery also reports its options while it
  // renders; answering those restarted this layout's render without end and crashed the page.
  const subscribe = useCallback((notify: () => void) => {
    const changed = notifyManager.batchCalls(notify);
    return queryClient.getQueryCache().subscribe((event) => { if (event.type === "updated") changed(); });
  }, [queryClient]);
  useSyncExternalStore(subscribe, () => { const state = queryClient.getQueryState(key); return `${state?.isInvalidated}:${state?.status}:${state?.dataUpdatedAt}`; });
  useEffect(() => {
    if (!query.dataUpdatedAt) return;
    const timer = setTimeout(() => { void queryClient.invalidateQueries({ queryKey: key, refetchType: "none" }); }, Math.max(1, query.dataUpdatedAt + 24 * 60 * 60_000 - Date.now()));
    return () => clearTimeout(timer);
  }, [queryClient, projectId, identity, query.dataUpdatedAt]);
  const state = queryClient.getQueryState(key);
  return { ...query, data: session?.user.id && !query.isError && !state?.isInvalidated && query.dataUpdatedAt > Date.now() - 24 * 60 * 60_000 ? query.data : undefined };
}

export function useMyProjects(enabled = true) {
  return useQuery({
    queryKey: participantKeys.myProjects(),
    queryFn: () => participantsApi.getMyProjects(),
    enabled,
  });
}

export function useParticipants(projectId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: participantKeys.list(projectId ?? "__none__"),
    queryFn: () => participantsApi.list(projectId!),
    enabled: Boolean(projectId) && enabled,
  });
}

export function useInviteParticipant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      ...body
    }: InviteParticipantInput & { projectId: string }) => participantsApi.invite(projectId, body),
    onSuccess: (_d, { projectId }) => {
      void qc.invalidateQueries({ queryKey: participantKeys.list(projectId) });
      void qc.invalidateQueries({ queryKey: participantKeys.access(projectId) });
    },
  });
}

export function useUpdateParticipant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      participantId,
      ...body
    }: UpdateParticipantInput & { projectId: string; participantId: string }) =>
      participantsApi.update(projectId, participantId, body),
    onSuccess: (_d, { projectId }) => {
      void qc.invalidateQueries({ queryKey: participantKeys.list(projectId) });
      void qc.invalidateQueries({ queryKey: participantKeys.access(projectId) });
    },
  });
}

export function useRemoveParticipant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, participantId }: { projectId: string; participantId: string }) =>
      participantsApi.remove(projectId, participantId),
    onSuccess: (_d, { projectId }) => {
      void qc.invalidateQueries({ queryKey: participantKeys.list(projectId) });
      void qc.invalidateQueries({ queryKey: participantKeys.access(projectId) });
    },
  });
}

export function useProjectInvite(token: string | undefined) {
  return useQuery({
    queryKey: participantKeys.invite(token ?? "__none__"),
    queryFn: () => participantsApi.getInvite(token!),
    enabled: Boolean(token),
    retry: false,
  });
}

export function useAcceptProjectInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => participantsApi.acceptInvite(token),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: participantKeys.myProjects() });
      qc.invalidateQueries({ queryKey: participantKeys.access(data.projectId) });
    },
  });
}
