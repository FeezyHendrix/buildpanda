import api from "./client";

export type DocumentKind = "schedule" | "quote" | "order" | "custom";
/** The description is always shown; these are the columns a document may add. */
export type DocumentColumn = "quantity" | "rate" | "amount" | "drawing";

export interface DocumentLine {
  rowId: string;
  version: number;
  description: string;
  qty: number | null;
  unit: string | null;
  rate: number | null;
  amount: number | null;
  drawing: string;
}

export interface DocumentStatus {
  upToDate: boolean;
  changed: number;
  removed: number;
  added: number;
}

export interface TakeoffDocumentSummary {
  id: string;
  takeoffId: string;
  title: string;
  kind: DocumentKind;
  request: string;
  lineCount: number;
  total: number | null;
  status: DocumentStatus;
  createdBy: string | null;
  createdAt: string;
  refreshedAt: string;
}

export interface TakeoffDocument extends TakeoffDocumentSummary {
  /** Measurements the take-off held when this was made that it does not include, by name. */
  leftOut: string[];
  intro: string | null;
  notes: string | null;
  columns: DocumentColumn[];
  sections: { heading: string; subtotal: number | null; lines: DocumentLine[] }[];
}

export interface UpdateDocumentInput {
  title?: string;
  intro?: string | null;
  notes?: string | null;
}

const base = (takeoffId: string) => `/takeoffs/${takeoffId}/documents`;

export const takeoffDocumentsApi = {
  list: (takeoffId: string) => api.get<TakeoffDocumentSummary[]>(base(takeoffId)).then((r) => r.data),
  get: (takeoffId: string, documentId: string) => api.get<TakeoffDocument>(`${base(takeoffId)}/${documentId}`).then((r) => r.data),
  /** Panda AI plans the document; the figures come from the measurements. */
  create: (takeoffId: string, request: string) => api.post<TakeoffDocument>(base(takeoffId), { request }).then((r) => r.data),
  update: (takeoffId: string, documentId: string, body: UpdateDocumentInput) =>
    api.patch<TakeoffDocument>(`${base(takeoffId)}/${documentId}`, body).then((r) => r.data),
  /** The same structure with today's figures. */
  refresh: (takeoffId: string, documentId: string) => api.post<TakeoffDocument>(`${base(takeoffId)}/${documentId}/refresh`).then((r) => r.data),
  remove: (takeoffId: string, documentId: string) => api.delete(`${base(takeoffId)}/${documentId}`).then(() => undefined),
};
