import { useMutation, type MutationFunction, type UseMutationOptions } from "@tanstack/react-query";
import type { ProjectAction } from "@/lib/project-actions";
import { useProjectActionGuard } from "./use-project-action";

export function useProtectedProjectMutation<TData, TVariables>(action: ProjectAction, options: UseMutationOptions<TData, Error, TVariables> & { mutationFn: MutationFunction<TData, TVariables> }, projectId?: string) {
  const { capture } = useProjectActionGuard();
  return useMutation({ ...options, mutationFn: async (variables: TVariables, context) => {
    const id = projectId ?? (variables as { projectId?: string } | undefined)?.projectId;
    if (!id) throw new Error("Choose a project before continuing.");
    const current = capture(id, action);
    const result = await options.mutationFn(variables, context);
    current();
    return result;
  } });
}
