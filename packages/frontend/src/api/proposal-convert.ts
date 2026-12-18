// Turning an accepted proposal into a project: what can be carried over.

export const CONVERT_SECTIONS = [
  "programme",
  "milestones",
  "budget",
  "materials",
  "drawings",
  "documents",
  "permits",
  "selections",
  "safety",
  "client",
] as const;
export type ConvertSection = (typeof CONVERT_SECTIONS)[number];
export type ConvertInclude = Partial<Record<ConvertSection, boolean>>;

export interface ConvertPreviewSection {
  key: ConvertSection;
  label: string;
  count: number;
  detail: string;
  available: boolean;
}

export interface ConvertPreview {
  proposalId: string;
  alreadyConverted: boolean;
  projectId: string | null;
  sections: ConvertPreviewSection[];
  setup: { projectType: string; buildingType: string; timeline: string; source: string };
  contractSum: number;
  currency: string;
  warnings: string[];
}
