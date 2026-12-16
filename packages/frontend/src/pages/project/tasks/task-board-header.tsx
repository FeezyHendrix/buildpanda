import { CreateButton } from "@/components/molecules/create-button";
import { PageHeader } from "@/components/molecules/page-header";
import { FilterPills } from "@/components/molecules/list-filter-bar";

export type TaskBoardScope = "assigned" | "all";
const SCOPES = [{ value: "assigned", label: "My tasks" }, { value: "all", label: "All tasks" }] as const;

interface Props {
  onCreate?: () => void;
  scope: TaskBoardScope;
  onScopeChange?: (scope: TaskBoardScope) => void;
}

export function TaskBoardHeader({ onCreate, scope, onScopeChange }: Props) {
  return <>
    <PageHeader topBar title="Tasks" actions={onCreate ? <CreateButton onClick={onCreate}>New task</CreateButton> : undefined} />
    {onScopeChange ? <FilterPills items={SCOPES} value={scope} onChange={onScopeChange} ariaLabel="Task board scope" className="mt-6" /> : null}
  </>;
}
