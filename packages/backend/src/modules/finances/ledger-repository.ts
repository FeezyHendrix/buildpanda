import type { Knex } from "knex";
import type { LedgerType } from "./types.ts";

interface LedgerAppend {
  ledgerId: string;
  projectId: string;
  buildingId?: string;
  entryDate: string;
  description: string;
  amount: number;
  type: LedgerType;
  proofFileId?: string | null; createdById?: string | null;
}

export async function sharedBuildingId(db: Knex, projectId: string): Promise<string> {
  const row = await db("buildings")
    .where({ project_id: projectId, kind: "shared" })
    .select("id")
    .first();
  if (!row) throw new Error(`No shared building for project ${projectId}`);
  return row.id;
}

export async function appendLedger(trx: Knex.Transaction, entry: LedgerAppend): Promise<void> {
  const nextSortOrder =
    Number(
      (
        await trx("payment_ledger")
          .where({ project_id: entry.projectId })
          .max<{ max: number | null }>({ max: "sort_order" })
          .first()
      )?.max ?? -1,
    ) + 1;

  await trx("payment_ledger").insert({
    id: entry.ledgerId,
    project_id: entry.projectId,
    building_id: entry.buildingId ?? (await sharedBuildingId(trx, entry.projectId)),
    entry_date: entry.entryDate,
    description: entry.description,
    amount: entry.amount,
    type: entry.type,
    proof_file_id: entry.proofFileId ?? null, created_by_id: entry.createdById ?? null,
    sort_order: nextSortOrder,
  });
}

