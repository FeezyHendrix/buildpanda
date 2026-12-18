import type { Knex } from "knex";
import { NotFoundError } from "../../lib/errors.ts";
import { preconRepository } from "../panda-ai/pdf-takeoff/repository.ts";
import { preconService } from "../panda-ai/pdf-takeoff/service.ts";
import { staleLookupFromPlans } from "../panda-ai/pdf-takeoff/stale.ts";
import { attentionItems } from "./attention.ts";
import { basisOf, manifestOf } from "./basis.ts";
import { plansRepository } from "./plans-repository.ts";
import { proposalsRepository } from "./repository.ts";
import type { AttentionItem } from "./types.ts";

/** Gathers the facts the attention queue reads, in one round of batched queries. */
export function attentionService(db: Knex) {
  const repo = proposalsRepository(db);
  // Take-offs are read through their own service, which already knows which drawings were replaced.
  const takeoffs = preconService(preconRepository(db), undefined, staleLookupFromPlans(plansRepository(db)));

  return {
    async forProposal(proposalId: string, orgId: string, include: { takeoffs: boolean }, now = new Date()): Promise<AttentionItem[]> {
      const row = await repo.getById(proposalId, orgId);
      if (!row) throw new NotFoundError("Proposal");
      const [plans, confirmed, estimate, sessions] = await Promise.all([
        repo.listPlans(proposalId),
        repo.latestBasisConfirmation(proposalId),
        repo.getActiveEstimate(proposalId),
        include.takeoffs ? takeoffs.listSessions(orgId, proposalId) : Promise.resolve([]),
      ]);
      const [items, schedule] =
        estimate?.status === "Draft" ? await Promise.all([repo.getItems(estimate.id), repo.getSchedule(estimate.id)]) : [[], []];
      return attentionItems({
        proposal: repo.toProposal(row),
        basis: basisOf(manifestOf(plans), confirmed),
        plans,
        estimate,
        items,
        schedule,
        takeoffs: sessions,
        now,
      });
    },
  };
}
