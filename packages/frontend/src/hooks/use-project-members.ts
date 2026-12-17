import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { projectMembersApi } from "@/api/project-members";
import { participantKeys, useProjectAccess } from "@/hooks/use-participants";
import { canResourceAction } from "@/lib/project-types";

const candidateKey = (projectId: string) => ["projects", projectId, "member-candidates"] as const;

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
