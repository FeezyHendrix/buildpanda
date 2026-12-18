import type { Knex } from "knex";

/**
 * A tender starts as an enquiry. Before anyone prices it, the contractor
 * records the basis of the tender (when it is due, under what contract, in
 * which units, who is responsible) and decides whether to pursue it. Documents
 * are registered with what they are and where they came from, and the QS
 * confirms which set the tender is priced on; that confirmation freezes a
 * manifest of the files and their hashes.
 *
 * Every proposal that exists was already being priced, so each one is
 * recorded as pursued by the person who opened it.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable("proposals", (table) => {
    table.text("country");
    table.text("units").notNullable().defaultTo("metric");
    table.text("contract_basis");
    table.timestamp("due_at", { useTz: true });
    table.text("due_timezone");
    table.text("owner_id").references("id").inTable("user").onDelete("SET NULL");
    table.text("client_contact");
    table.jsonb("target_trades").notNullable().defaultTo("[]");
    table.text("constraints");
    table.text("bid_decision");
    table.text("bid_decision_reason");
    table.text("bid_review_on");
    table.text("bid_decided_by").references("id").inTable("user").onDelete("SET NULL");
    table.timestamp("bid_decided_at", { useTz: true });
  });
  await knex.raw(`ALTER TABLE proposals ADD CONSTRAINT proposals_units_check CHECK (units IN ('metric', 'imperial'))`);
  await knex.raw(`ALTER TABLE proposals ADD CONSTRAINT proposals_contract_basis_check
    CHECK (contract_basis IS NULL OR contract_basis IN ('lump_sum', 'remeasurement', 'cost_plus', 'design_build', 'other'))`);
  await knex.raw(`ALTER TABLE proposals ADD CONSTRAINT proposals_bid_decision_check
    CHECK (bid_decision IS NULL OR bid_decision IN ('pursue', 'hold', 'decline'))`);
  await knex.raw(`UPDATE proposals
    SET bid_decision = 'pursue', bid_decided_at = created_at, bid_decided_by = created_by, owner_id = created_by`);

  await knex.schema.alterTable("proposal_plans", (table) => {
    table.text("kind").notNullable().defaultTo("drawing");
    table.text("issue_name");
    table.text("issue_date");
    table.text("design_stage");
    table.text("received_on");
    table.text("origin");
  });
  await knex.raw(`ALTER TABLE proposal_plans ADD CONSTRAINT proposal_plans_kind_check
    CHECK (kind IN ('drawing', 'specification', 'addendum', 'boq', 'other'))`);

  await knex.schema.createTable("precon_basis_confirmations", (table) => {
    table.text("id").primary();
    table.text("proposal_id").notNullable().references("id").inTable("proposals").onDelete("CASCADE");
    table.text("confirmed_by").references("id").inTable("user").onDelete("SET NULL");
    table.timestamp("confirmed_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.text("note");
    table.jsonb("manifest").notNullable();
    table.text("manifest_hash").notNullable();
    table.integer("document_count").notNullable();
    table.index(["proposal_id", "confirmed_at"], "precon_basis_confirmations_proposal_index");
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists("precon_basis_confirmations");

  await knex.raw("ALTER TABLE proposal_plans DROP CONSTRAINT IF EXISTS proposal_plans_kind_check");
  await knex.schema.alterTable("proposal_plans", (table) => {
    table.dropColumn("kind");
    table.dropColumn("issue_name");
    table.dropColumn("issue_date");
    table.dropColumn("design_stage");
    table.dropColumn("received_on");
    table.dropColumn("origin");
  });

  await knex.raw("ALTER TABLE proposals DROP CONSTRAINT IF EXISTS proposals_bid_decision_check");
  await knex.raw("ALTER TABLE proposals DROP CONSTRAINT IF EXISTS proposals_contract_basis_check");
  await knex.raw("ALTER TABLE proposals DROP CONSTRAINT IF EXISTS proposals_units_check");
  await knex.schema.alterTable("proposals", (table) => {
    table.dropColumn("country");
    table.dropColumn("units");
    table.dropColumn("contract_basis");
    table.dropColumn("due_at");
    table.dropColumn("due_timezone");
    table.dropColumn("owner_id");
    table.dropColumn("client_contact");
    table.dropColumn("target_trades");
    table.dropColumn("constraints");
    table.dropColumn("bid_decision");
    table.dropColumn("bid_decision_reason");
    table.dropColumn("bid_review_on");
    table.dropColumn("bid_decided_by");
    table.dropColumn("bid_decided_at");
  });
}
