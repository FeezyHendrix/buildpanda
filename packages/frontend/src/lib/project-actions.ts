import type { ProjectAccess } from "./project-types";
export const projectActions = {
  financeRead: [["finances", "view"]], financeSignOff: [["finances", "view"], ["finances", "approve"]], financeDispute: [["finances", "view"], ["finances", "dispute"]], costRead: [["finances", "viewCosts"]], financeManage: [["finances", "manage"]], financeApprove: [["finances", "manage"], ["finances", "approve"]],
  stagesRead: [["stages", "view"]], stagesManage: [["stages", "manage"]], changesRead: [["change-requests", "view"]], changesManage: [["change-requests", "manage"]],
  changesComment: [["change-requests", "view"], ["comments", "post"]], documentsUpload: [["documents", "upload"]],
} as const;
export type ProjectAction = keyof typeof projectActions;
export function allowsProjectAction(access: ProjectAccess | undefined, action: ProjectAction) { return Boolean(access) && projectActions[action].every(([resource, verb]) => access?.permissions?.[resource]?.includes(verb) === true); }
