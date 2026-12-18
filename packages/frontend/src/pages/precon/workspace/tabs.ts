/** The estimate's sections, in the order the work runs. The id is the last part of the address. */
export const WORKSPACE_TABS = [
  { id: "overview", label: "Overview" },
  { id: "documents", label: "Documents" },
  { id: "takeoff", label: "Takeoff" },
  { id: "boq", label: "BoQ" },
  { id: "proposal", label: "Proposal" },
] as const;

export type WorkspaceTabId = (typeof WORKSPACE_TABS)[number]["id"];

export const isWorkspaceTab = (value: string | undefined): value is WorkspaceTabId => WORKSPACE_TABS.some((t) => t.id === value);

export const WORKSPACE_TAB_LABEL = Object.fromEntries(WORKSPACE_TABS.map((t) => [t.id, t.label])) as Record<WorkspaceTabId, string>;
