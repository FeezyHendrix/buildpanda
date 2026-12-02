import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { dataCommitmentApi } from "@/api/data-commitment";
import { authClient } from "@/lib/auth-client";
import { useMyOrgRole } from "@/hooks/use-organization";

const dataCommitmentKey = ["data-commitment", "status"] as const;

export function useDataCommitment(enabled: boolean) {
  return useQuery({
    queryKey: dataCommitmentKey,
    queryFn: () => dataCommitmentApi.status(),
    enabled,
    staleTime: 1000 * 60 * 5,
    retry: false,
  });
}

export function useAcceptDataCommitment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => dataCommitmentApi.accept(),
    onSuccess: (status) => qc.setQueryData(dataCommitmentKey, status),
  });
}

/**
 * Where the workspace owner stands with the data commitment. `open` is true
 * while the dialog is on screen; `settled` is false until that is known, so a
 * guided tour can wait for it and never start under the dialog.
 */
export function useDataCommitmentState() {
  const { data: session } = authClient.useSession();
  const role = useMyOrgRole();
  // "owner" = the company/workspace owner (better-auth member.role), NOT a
  // project client. Exclude project_owner accounts so the client never sees it.
  const accountType = (session?.user as { accountType?: string | null } | undefined)?.accountType ?? null;
  const isWorkspaceOwner = role === "owner" && accountType !== "project_owner";
  const { data: status, isPending } = useDataCommitment(isWorkspaceOwner);
  const open = isWorkspaceOwner && !isPending && status?.accepted === false;
  return { open, settled: !isWorkspaceOwner || !isPending };
}
