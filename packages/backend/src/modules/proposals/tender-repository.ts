import type { Knex } from "knex";
import { assertTransaction } from "./estimate-db.ts";
import type { BasisConfirmationRow, BasisManifestEntry, BidDecision, ProposalRow } from "./types.ts";

// The tender side of a proposal: the decision to pursue it and the document
// basis the QS confirmed.
export function tenderRepository(db: Knex) {
  /**
   * The proposal under its row lock, for a write that must see the decision
   * and the status as they are. Lock order is estimates first, then the
   * proposal: the revision and response paths already take them that way.
   */
  async function lockProposal(id: string, orgId: string): Promise<ProposalRow | null> {
    const trx = assertTransaction(db, "lockProposal");
    const row = await trx<ProposalRow>("proposals").where({ id, org_id: orgId }).forUpdate().first();
    return row ?? null;
  }

  async function setBidDecision(
    id: string,
    data: { decision: BidDecision; reason: string | null; reviewOn: string | null; decidedBy: string; decidedAt: string },
  ): Promise<void> {
    await db("proposals").where({ id }).update({
      bid_decision: data.decision,
      bid_decision_reason: data.reason,
      bid_review_on: data.reviewOn,
      bid_decided_by: data.decidedBy,
      bid_decided_at: data.decidedAt,
      updated_at: data.decidedAt,
    });
  }

  const isOrgMember = async (orgId: string, userId: string): Promise<boolean> =>
    Boolean(await db("member").where({ organizationId: orgId, userId }).first("userId"));

  async function latestBasisConfirmation(proposalId: string): Promise<BasisConfirmationRow | null> {
    const row = await db("precon_basis_confirmations as c")
      .leftJoin("user as u", "u.id", "c.confirmed_by")
      .where("c.proposal_id", proposalId)
      .orderBy("c.confirmed_at", "desc")
      .first("c.*", "u.name as confirmed_by_name");
    return (row as BasisConfirmationRow | undefined) ?? null;
  }

  async function insertBasisConfirmation(data: {
    id: string;
    proposalId: string;
    confirmedBy: string;
    note: string | null;
    manifest: BasisManifestEntry[];
    manifestHash: string;
  }): Promise<void> {
    await db("precon_basis_confirmations").insert({
      id: data.id,
      proposal_id: data.proposalId,
      confirmed_by: data.confirmedBy,
      note: data.note,
      manifest: JSON.stringify(data.manifest),
      manifest_hash: data.manifestHash,
      document_count: data.manifest.length,
    });
  }

  return { lockProposal, setBidDecision, isOrgMember, latestBasisConfirmation, insertBasisConfirmation };
}

export type TenderRepository = ReturnType<typeof tenderRepository>;
