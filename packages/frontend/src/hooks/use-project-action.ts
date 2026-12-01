import { useEffect, useRef } from "react";
import { useQuery, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import { useSession } from "@/stores/auth";
import { allowsProjectAction, type ProjectAction } from "@/lib/project-actions";
import type { ProjectAccess } from "@/lib/project-types";
import { participantKeys, useProjectAccess } from "./use-participants";
export function useProjectActionGuard() {
  const queryClient = useQueryClient(), { data: session } = useSession();
  const identity = `${session?.user.id ?? ""}:${session?.session.activeOrganizationId ?? ""}`;
  const current = useRef(identity); current.current = identity;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const guard = (projectId: string, action: ProjectAction) => {
    const state = queryClient.getQueryState<ProjectAccess>([...participantKeys.access(projectId), current.current]);
    if (!mounted.current || !current.current.split(":")[0] || !state?.data || state.isInvalidated || state.status !== "success" || Date.now() - state.dataUpdatedAt > 24 * 60 * 60_000 || !allowsProjectAction(state.data, action)) throw new Error("Your current project access does not allow this action.");
  };
  return { identity, guard, capture: (projectId: string, action: ProjectAction) => {
    const binding = current.current; guard(projectId, action);
    return () => { if (binding !== current.current || !navigator.onLine) throw new Error("Your account, workspace, or connection changed. Open this form again."); guard(projectId, action); };
  } };
}
export function useProjectAction(projectId: string | undefined, action: ProjectAction) {
  const access = useProjectAccess(projectId), controls = useProjectActionGuard();
  return { ...controls, scope: JSON.stringify(access.data?.permissions ?? {}), allowed: !access.isError && allowsProjectAction(access.data, action) };
}
export function useProtectedProjectQuery<T, R = T>(projectId: string | undefined, action: ProjectAction, options: Omit<UseQueryOptions<T, Error, R>, "queryFn"> & { queryFn: () => Promise<T> }) {
  const { allowed, capture, identity, scope } = useProjectAction(projectId, action);
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!projectId) return;
    queryClient.removeQueries({ predicate: (entry) => entry.queryKey.slice(0, 3).every((part, index) => part === options.queryKey[index]) && entry.queryKey.includes(projectId) && entry.queryKey.length >= 2 && (entry.queryKey[entry.queryKey.length - 2] !== identity || entry.queryKey[entry.queryKey.length - 1] !== scope) });
  }, [queryClient, projectId, identity, scope, options.queryKey[0]]);
  const query = useQuery<T, Error, R>({ ...options, placeholderData: undefined, queryKey: [...options.queryKey, identity, scope], enabled: Boolean(projectId) && allowed && options.enabled !== false,
    queryFn: async () => { const current = capture(projectId!, action); const result = await options.queryFn(); current(); return result; } });
  return { ...query, data: allowed ? query.data : undefined };
}
