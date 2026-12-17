import type { Knex } from "knex";

/**
 * VAT becomes a company switch. A contractor under the registration threshold
 * cannot charge VAT, yet every estimate, certificate and claim added 7.5 %.
 * New companies start with it off; companies already on BuildPanda keep it on
 * so their next estimate does not change under them.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable("organization", (table) => {
    table.boolean("charges_vat").notNullable().defaultTo(false);
  });
  await knex("organization").update({ charges_vat: true });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable("organization", (table) => {
    table.dropColumn("charges_vat");
  });
}
