import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { projectMembersApi } from "@/api/project-members";
import { participantKeys, useProjectAccess } from "@/hooks/use-participants";
import { canResourceAction } from "@/lib/project-types";

const candidateKey = (projectId: string) => ["projects", projectId, "member-candidates"] as const;
const memberAccessKey = (projectId: string, userId: string) => ["projects", projectId, "member-access", userId] as const;

/** True when the company role holds owner or admin; a role can read "employee,foreman". */
export function isCompanyAdminRole(role: string | null | undefined): boolean {
  return (role ?? "").split(",").map((t) => t.trim()).some((t) => t === "owner" || t === "admin");
}

function useCanManageTeam(projectId: string): boolean {
  const { data: access, isError } = useProjectAccess(projectId);
  return !isError && Boolean(access && canResourceAction(access, "participants", "manage"));
}

export function useMemberCandidates(projectId: string, enabled: boolean) {
  const canManage = useCanManageTeam(projectId);
  const query = useQuery({
    queryKey: candidateKey(projectId),
    queryFn: () => projectMembersApi.candidates(projectId),
    enabled: enabled && canManage,
  });
  return { ...query, data: canManage ? query.data : undefined };
}

function useInvalidateTeam(projectId: string) {
  const queryClient = useQueryClient();
  return () => Promise.all([
    queryClient.invalidateQueries({ queryKey: participantKeys.list(projectId) }),
    queryClient.invalidateQueries({ queryKey: candidateKey(projectId) }),
  ]);
}

export function useAddProjectMembers(projectId: string) {
  const canManage = useCanManageTeam(projectId);
  const invalidate = useInvalidateTeam(projectId);
  return useMutation({
    mutationFn: (userIds: string[]) => {
      if (!canManage) throw new Error("You do not have permission to add people to this project.");
      return projectMembersApi.add(projectId, userIds);
    },
    onSuccess: invalidate,
  });
}

export function useRemoveProjectMember(projectId: string) {
  const canManage = useCanManageTeam(projectId);
  const invalidate = useInvalidateTeam(projectId);
  return useMutation({
    mutationFn: (userId: string) => {
      if (!canManage) throw new Error("You do not have permission to change this project's team.");
      return projectMembersApi.remove(projectId, userId);
    },
    onSuccess: invalidate,
  });
}

/** Only a company owner or admin changes what a company member can do on a project; the API checks the same. */
export function useCanAdjustMemberAccess(projectId: string): boolean {
  const { data: access, isError } = useProjectAccess(projectId);
  return !isError && Boolean(access && canResourceAction(access, "participants", "manage") && isCompanyAdminRole(access.orgRole));
}

export function useMemberAccess(projectId: string, userId: string | undefined) {
  const canAdjust = useCanAdjustMemberAccess(projectId);
  const query = useQuery({
    queryKey: memberAccessKey(projectId, userId ?? ""),
    queryFn: () => projectMembersApi.access(projectId, userId!),
    enabled: Boolean(userId) && canAdjust,
  });
  return { ...query, data: canAdjust ? query.data : undefined };
}

export function useAdjustMemberAccess(projectId: string) {
  const canAdjust = useCanAdjustMemberAccess(projectId);
  const queryClient = useQueryClient();
  const invalidate = useInvalidateTeam(projectId);
  return useMutation({
    mutationFn: ({ userId, grants }: { userId: string; grants: Record<string, string[]> | null }) => {
      if (!canAdjust) throw new Error("Only a company owner or admin can change what someone can do on a project.");
      return projectMembersApi.adjust(projectId, userId, grants);
    },
    onSuccess: (_data, { userId }) =>
      Promise.all([invalidate(), queryClient.invalidateQueries({ queryKey: memberAccessKey(projectId, userId) })]),
  });
}
