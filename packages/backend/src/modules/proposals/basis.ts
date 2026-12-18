import { createHash } from "node:crypto";
import type { Basis, BasisConfirmation, BasisConfirmationRow, BasisManifestEntry, ProposalPlan } from "./types.ts";

// The document basis of a tender: which files, at which bytes, the QS said the
// price is built on. Pure functions, so the rules can be tested without a
// database.

/** The current documents, in a stable order, as they are frozen on confirmation. */
export function manifestOf(plans: ProposalPlan[]): BasisManifestEntry[] {
  return plans
    .filter((p) => p.revisionStatus === "current")
    .map((p) => ({
      planId: p.id,
      fileId: p.fileId,
      sha256: p.contentSha256,
      kind: p.kind,
      sheetCode: p.sheetCode,
      revision: p.revision,
      label: p.label,
    }))
    .sort((a, b) => (a.planId < b.planId ? -1 : a.planId > b.planId ? 1 : 0));
}

/**
 * One value for "the same set of files". A file stored before uploads were
 * hashed has no sha256, so its file id stands in: the set still changes when
 * that document is replaced.
 */
export function manifestHash(manifest: BasisManifestEntry[]): string {
  return createHash("sha256").update(JSON.stringify(manifest.map((m) => [m.planId, m.sha256 ?? m.fileId]))).digest("hex");
}

export function toConfirmation(row: BasisConfirmationRow): BasisConfirmation {
  return {
    id: row.id,
    confirmedAt: new Date(row.confirmed_at).toISOString(),
    confirmedBy: row.confirmed_by,
    confirmedByName: row.confirmed_by_name ?? null,
    note: row.note,
    documentCount: row.document_count,
  };
}

/** Compares what is current now with what was last confirmed. */
export function basisOf(current: BasisManifestEntry[], latest: BasisConfirmationRow | null): Basis {
  if (!latest) return { state: "none", currentCount: current.length, confirmation: null, changes: { added: 0, removed: 0 } };
  const confirmation = toConfirmation(latest);
  if (latest.manifest_hash === manifestHash(current)) {
    return { state: "confirmed", currentCount: current.length, confirmation, changes: { added: 0, removed: 0 } };
  }
  const confirmed = new Set(latest.manifest.map((m) => m.planId));
  const now = new Set(current.map((m) => m.planId));
  return {
    state: "changed",
    currentCount: current.length,
    confirmation,
    changes: {
      added: current.filter((m) => !confirmed.has(m.planId)).length,
      removed: latest.manifest.filter((m) => !now.has(m.planId)).length,
    },
  };
}
