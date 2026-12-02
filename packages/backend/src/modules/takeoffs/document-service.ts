import { BadRequestError, NotFoundError } from "../../lib/errors.ts";
import { generateId } from "../../lib/ids.ts";
import { LLMValidationError, isLlmConfigured } from "../../lib/llm.ts";
import type { PreconSession, PreconSnapshot } from "../panda-ai/pdf-takeoff/types.ts";
import { defaultDocumentLlm, documentStatus, documentTotal, planMessages, refreshSections, resolvePlan, type DocumentLlm } from "./document-planner.ts";
import type { TakeoffDocumentsRepository } from "./document-repository.ts";
import type { CreateDocumentBody, Measurement, TakeoffDocument, TakeoffDocumentRow, TakeoffDocumentSummary, UpdateDocumentBody } from "./document-types.ts";

/** The take-off a document belongs to, already checked against the caller's organization. */
export interface DocumentTakeoff {
  id: string;
  proposalId: string | null;
}

interface Deps {
  repo: TakeoffDocumentsRepository;
  /** Resolves the take-off in the caller's organization, or throws NotFound. */
  takeoff: (takeoffId: string, orgId: string) => Promise<DocumentTakeoff>;
  sessions: {
    listSessionsForTakeoff(orgId: string, takeoffId: string, proposalId: string | null): Promise<PreconSession[]>;
    getSnapshot(sessionId: string): Promise<PreconSnapshot>;
  };
  llm?: DocumentLlm;
  llmConfigured?: () => boolean;
}

function toSummary(row: TakeoffDocumentRow, measurements: Measurement[]): TakeoffDocumentSummary {
  const lines = row.sections.flatMap((s) => s.lines);
  return {
    id: row.id,
    takeoffId: row.takeoff_id,
    title: row.title,
    kind: row.kind,
    request: row.request,
    lineCount: lines.length,
    total: documentTotal(row.columns, lines),
    status: documentStatus(row.sections, new Date(row.refreshed_at), measurements),
    createdBy: row.created_by,
    createdAt: new Date(row.created_at).toISOString(),
    refreshedAt: new Date(row.refreshed_at).toISOString(),
  };
}

// What the document does not cover, so nobody sends a quote believing it is the whole job.
// New measurements are counted by the status; these are the ones passed over when it was made.
function leftOutOf(row: TakeoffDocumentRow, measurements: Measurement[]): string[] {
  const held = new Set(row.sections.flatMap((s) => s.lines.map((l) => l.rowId)));
  const made = new Date(row.refreshed_at);
  return measurements.filter((m) => !held.has(m.rowId) && !(m.createdAt !== null && new Date(m.createdAt) > made)).map((m) => m.description).slice(0, 20);
}

const toDocument = (row: TakeoffDocumentRow, measurements: Measurement[]): TakeoffDocument => ({
  ...toSummary(row, measurements),
  leftOut: leftOutOf(row, measurements),
  intro: row.intro,
  notes: row.notes,
  columns: row.columns,
  sections: row.sections.map((s) => ({ ...s, subtotal: documentTotal(row.columns, s.lines) })),
});

export function takeoffDocumentsService({ repo, takeoff, sessions, llm = defaultDocumentLlm, llmConfigured = isLlmConfigured }: Deps) {
  // Every live measurement in the folder: the current take-off of each
  // drawing, less headings, notes and rejected lines.
  async function measurementsOf(orgId: string, folder: DocumentTakeoff): Promise<Measurement[]> {
    const live = (await sessions.listSessionsForTakeoff(orgId, folder.id, folder.proposalId)).filter((s) => s.supersededBy === null);
    const snapshots = await Promise.all(live.map((s) => sessions.getSnapshot(s.id)));
    return snapshots.flatMap((snapshot) =>
      snapshot.rows
        .filter((r) => (r.rowType === "item" || r.rowType === "provisional_sum") && r.status !== "rejected")
        .map((r) => ({
          rowId: r.id,
          version: r.version,
          description: r.description,
          group: r.elementGroup,
          qty: r.qty,
          unit: r.unit,
          rate: r.rate,
          amount: r.amount,
          drawing: snapshot.session.title,
          createdAt: r.createdAt ?? null,
        })),
    );
  }

  async function requireDocument(folder: DocumentTakeoff, documentId: string): Promise<TakeoffDocumentRow> {
    const row = await repo.byId(documentId, folder.id);
    if (!row) throw new NotFoundError("Document");
    return row;
  }

  return {
    async list(takeoffId: string, orgId: string): Promise<TakeoffDocumentSummary[]> {
      const folder = await takeoff(takeoffId, orgId);
      const [rows, measurements] = await Promise.all([repo.listByTakeoff(folder.id), measurementsOf(orgId, folder)]);
      return rows.map((row) => toSummary(row, measurements));
    },

    async get(takeoffId: string, orgId: string, documentId: string): Promise<TakeoffDocument> {
      const folder = await takeoff(takeoffId, orgId);
      const [row, measurements] = await Promise.all([requireDocument(folder, documentId), measurementsOf(orgId, folder)]);
      return toDocument(row, measurements);
    },

    // Panda AI plans the structure and the words; every figure comes from the
    // measurement record. The result is stored with its author and time.
    async create(takeoffId: string, orgId: string, userId: string, body: CreateDocumentBody): Promise<TakeoffDocument> {
      const folder = await takeoff(takeoffId, orgId);
      const request = body.request.trim();
      const measurements = await measurementsOf(orgId, folder);
      if (measurements.length === 0) throw new BadRequestError("Measure something first: a document is made from this take-off's measurements");
      if (!llmConfigured()) throw new BadRequestError("Panda AI is not configured on this server");
      const { messages, idByAlias } = planMessages(request, measurements);
      // a reply the planner cannot read is the person's cue to rephrase, not a server fault to decode
      const plan = await llm(messages).catch((error: unknown) => {
        if (error instanceof LLMValidationError) return null;
        throw error;
      });
      if (!plan) throw new BadRequestError("Panda AI could not plan that document. Say what it is for and try again.");
      const { columns, sections } = resolvePlan(plan, idByAlias, measurements);
      const row = await repo.insert({
        id: generateId("tkd"),
        takeoff_id: folder.id,
        title: plan.title.trim(),
        kind: plan.kind,
        request,
        intro: plan.intro.trim() || null,
        notes: plan.notes.trim() || null,
        columns,
        sections,
        created_by: userId,
      });
      return toDocument(row, measurements);
    },

    // The human edit: the words are theirs to change; the figures are not typed here.
    async update(takeoffId: string, orgId: string, userId: string, documentId: string, body: UpdateDocumentBody): Promise<TakeoffDocument> {
      const folder = await takeoff(takeoffId, orgId);
      const existing = await requireDocument(folder, documentId);
      const text = (value: string | null | undefined) => (value === undefined ? undefined : value?.trim() || null);
      const row = await repo.update(existing.id, {
        ...(body.title !== undefined ? { title: body.title.trim() } : {}),
        ...(body.intro !== undefined ? { intro: text(body.intro) } : {}),
        ...(body.notes !== undefined ? { notes: text(body.notes) } : {}),
        edited_by: userId,
      });
      return toDocument(row, await measurementsOf(orgId, folder));
    },

    // Bring the document back in step: the same structure, today's figures.
    // Measurements made since are not added: the document was not asked for them.
    async refresh(takeoffId: string, orgId: string, userId: string, documentId: string): Promise<TakeoffDocument> {
      const folder = await takeoff(takeoffId, orgId);
      const [existing, measurements] = await Promise.all([requireDocument(folder, documentId), measurementsOf(orgId, folder)]);
      const row = await repo.replaceSections(existing.id, refreshSections(existing.sections, measurements), userId);
      return toDocument(row, measurements);
    },

    async remove(takeoffId: string, orgId: string, documentId: string): Promise<void> {
      const folder = await takeoff(takeoffId, orgId);
      if ((await repo.remove(documentId, folder.id)) === 0) throw new NotFoundError("Document");
    },
  };
}
