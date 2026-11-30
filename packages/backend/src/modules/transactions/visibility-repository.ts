import type { Knex } from "knex";
export function applyExpenseVisibility(query: Knex.QueryBuilder, readerId?: string, table = "project_transactions") {
  if (readerId !== undefined) query.where(`${table}.created_by_id`, readerId);
}
