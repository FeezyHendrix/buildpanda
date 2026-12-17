import type { Knex } from "knex";

/**
 * Two seed lists each added a global Health and Safety category, differing
 * only in a capital letter, so every project listed the same category twice.
 * Documents filed under the copy move to the original, then the copy goes.
 */
const KEEP = "cat_doc_safety";
const COPY = "cat_doc_hs";

export async function up(knex: Knex): Promise<void> {
  const keep = await knex("document_categories").where({ id: KEEP }).first("id");
  if (!keep) return; // Only the copy exists here, so it is not a duplicate.
  await knex("project_documents").where({ category_id: COPY }).update({ category_id: KEEP });
  await knex("document_categories").where({ id: COPY }).del();
}

export async function down(knex: Knex): Promise<void> {
  // The merge is not reversed: which documents had used the copy is not kept.
  await knex("document_categories")
    .insert({ id: COPY, name: "Health & safety", group: "document" })
    .onConflict("id")
    .ignore();
}
