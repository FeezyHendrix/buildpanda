export const DOCUMENT_KINDS = ["schedule", "quote", "order", "custom"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

// The description is always shown; these are the columns a document may add.
export const DOCUMENT_COLUMNS = ["quantity", "rate", "amount", "drawing"] as const;
export type DocumentColumn = (typeof DOCUMENT_COLUMNS)[number];

/** One measurement as a document holds it: the figures as they stood, and where they came from. */
export interface DocumentLine {
  rowId: string;
  /** The measurement's version when the line was taken; a later version means the document is behind. */
  version: number;
  description: string;
  qty: number | null;
  unit: string | null;
  rate: number | null;
  amount: number | null;
  drawing: string;
}

export interface DocumentSection {
  heading: string;
  lines: DocumentLine[];
}

/** A measurement in the take-off right now, as the documents see it. */
export interface Measurement extends DocumentLine {
  group: string | null;
  createdAt: string | null;
}

export interface TakeoffDocumentRow {
  id: string;
  takeoff_id: string;
  title: string;
  kind: DocumentKind;
  request: string;
  intro: string | null;
  notes: string | null;
  columns: DocumentColumn[];
  sections: DocumentSection[];
  created_by: string | null;
  edited_by: string | null;
  refreshed_at: Date;
  created_at: Date;
  updated_at: Date;
}

/** How far the measurements have moved since the document's lines were taken. */
export interface DocumentStatus {
  upToDate: boolean;
  /** Lines whose measurement was edited. */
  changed: number;
  /** Lines whose measurement was deleted or rejected. */
  removed: number;
  /** Measurements made after the document that it does not hold. */
  added: number;
}

export interface TakeoffDocumentSummary {
  id: string;
  takeoffId: string;
  title: string;
  kind: DocumentKind;
  request: string;
  lineCount: number;
  /** Sum of the line amounts when the document shows amounts; otherwise null. */
  total: number | null;
  status: DocumentStatus;
  createdBy: string | null;
  createdAt: string;
  refreshedAt: string;
}

export interface TakeoffDocument extends TakeoffDocumentSummary {
  /** Measurements the take-off held when the document was made that it does not include, by name. */
  leftOut: string[];
  intro: string | null;
  notes: string | null;
  columns: DocumentColumn[];
  sections: (DocumentSection & { subtotal: number | null })[];
}

/** What the planner decides: structure and words. It never writes a number. */
export interface DocumentPlan {
  title: string;
  kind: DocumentKind;
  intro: string;
  notes: string;
  columns: DocumentColumn[];
  sections: { heading: string; rowIds: string[] }[];
}

export interface CreateDocumentBody {
  request: string;
}

export interface UpdateDocumentBody {
  title?: string;
  intro?: string | null;
  notes?: string | null;
}
