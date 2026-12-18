import {
  DOCUMENT_ENTRIES,
  FINANCE_ENTRIES,
  MATERIALS_ENTRIES,
  NAV_ENTRIES,
  OPERATIONS_ENTRIES,
  PROGRESS_ENTRIES,
  SITE_CONTROL_ENTRIES,
  TASKS_ENTRY,
} from "@/components/organisms/project-sidebar/constants";

const RESOURCE_LABEL: Record<string, string> = {
  ac: "Access control",
  invitation: "Invitations",
  member: "Members",
  organization: "Organisation",
  team: "Teams",
  bim: "BIM models",
  buildings: "Buildings",
  "change-requests": "Change requests",
  complianceDocs: "Compliance documents",
  contractors: "Contractors",
  dailyLog: "Daily log",
  estimates: "Estimates",
  "key-dates": "Key dates",
  participants: "Team access",
  rateCards: "Rate cards",
  rfis: "RFIs",
  stages: "Build stages",
  takeoffs: "Take-offs",
};

const ACTION_LABEL: Record<string, string> = {
  viewAll: "View everyone's",
  viewCosts: "View costs",
  viewAllExpenses: "View all expenses",
};

export function humanizeResource(resource: string): string {
  return RESOURCE_LABEL[resource] ?? resource.charAt(0).toUpperCase() + resource.slice(1).replace(/-/g, " ");
}

export function humanizeAction(action: string): string {
  return ACTION_LABEL[action] ?? action.charAt(0).toUpperCase() + action.slice(1).replace(/-/g, " ");
}

/** Where each permission sits in the editor. A resource the server adds later lands in "More" until it is placed here. */
export const PERMISSION_GROUPS: readonly { name: string; keys: readonly string[] }[] = [
  { name: "Project", keys: ["project", "buildings", "tasks", "schedule", "stages", "key-dates", "documents", "bim"] },
  { name: "Quality & Risks", keys: ["inspections", "dailyLog", "risks"] },
  { name: "Commercial", keys: ["finances", "materials"] },
  { name: "Workflow", keys: ["rfis", "approvals", "selections", "change-requests"] },
  { name: "Compliance", keys: ["permits", "complianceDocs"] },
  { name: "Collaboration", keys: ["updates", "messages", "comments", "contractors", "participants"] },
  { name: "Pre-construction", keys: ["estimates", "takeoffs", "rateCards"] },
  { name: "Organisation", keys: ["organization", "member", "invitation", "team", "ac"] },
];

/** The editor's sections for these resources, in PERMISSION_GROUPS order, with anything unplaced under "More". */
export function groupPermissionResources(resourceKeys: string[]): { name: string; resources: string[] }[] {
  const placed = new Set(PERMISSION_GROUPS.flatMap((g) => g.keys));
  const groups = PERMISSION_GROUPS.map((g) => ({ name: g.name, resources: resourceKeys.filter((r) => g.keys.includes(r)) }));
  const more = resourceKeys.filter((r) => !placed.has(r));
  return [...groups, { name: "More", resources: more }].filter((g) => g.resources.length > 0);
}

/**
 * The pages each permission opens, read from the sidebar's own list so the two
 * can never disagree. It answers "which switch controls the Media Library?"
 * without a row for every page.
 */
const PAGES_BY_RESOURCE: Record<string, string[]> = (() => {
  const pages: Record<string, string[]> = {};
  const entries = [...NAV_ENTRIES, TASKS_ENTRY, ...PROGRESS_ENTRIES, ...OPERATIONS_ENTRIES, ...SITE_CONTROL_ENTRIES, ...MATERIALS_ENTRIES, ...DOCUMENT_ENTRIES, ...FINANCE_ENTRIES];
  for (const entry of entries) {
    if (!entry.resource) continue;
    const list = (pages[entry.resource] ??= []);
    if (!list.includes(entry.label)) list.push(entry.label);
  }
  return pages;
})();

/** "Plans, Media Library, Documents" for a resource that opens several pages; nothing when the row name already says it. */
export function pagesFor(resource: string): string | undefined {
  const pages = PAGES_BY_RESOURCE[resource] ?? [];
  if (pages.length === 0) return undefined;
  if (pages.length === 1 && pages[0]!.toLowerCase() === humanizeResource(resource).toLowerCase()) return undefined;
  return pages.join(", ");
}
