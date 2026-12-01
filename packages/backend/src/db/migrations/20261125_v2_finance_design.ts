import type { Knex } from "knex";

export async function up(db: Knex): Promise<void> {
  await db.schema.createTable("building_phases", (t) => {
    t.string("id").primary();
    t.string("project_id").notNullable().references("id").inTable("projects").onDelete("CASCADE");
    t.string("building_id").nullable().references("id").inTable("buildings").onDelete("CASCADE");
    t.string("name", 80).notNullable();
    t.integer("sort_order").notNullable().defaultTo(0);
    t.string("created_by_id").nullable().references("id").inTable("user").onDelete("SET NULL");
    t.timestamps(true, true);
    t.index(["project_id", "building_id", "sort_order"]);
  });
  await db.raw("CREATE UNIQUE INDEX building_phases_scope_name ON building_phases(project_id, coalesce(building_id, ''), lower(name))");
  await db.schema.alterTable("project_phases", (t) => {
    t.string("building_phase_id").nullable().references("id").inTable("building_phases").onDelete("SET NULL").index();
    t.timestamp("baseline_recorded_at", { useTz: true }).nullable();
    t.date("baseline_start_date").nullable(); t.date("baseline_end_date").nullable();
    t.string("created_by_id").nullable().references("id").inTable("user").onDelete("SET NULL");
  });
  await db.raw("ALTER TABLE project_phases ALTER COLUMN baseline_recorded_at SET DEFAULT now()");
  await db.raw(`INSERT INTO building_phases(id,project_id,building_id,name)
    SELECT 'bp_general_' || building_id, project_id, building_id, 'General' FROM project_phases GROUP BY project_id,building_id`);
  await db.raw(`UPDATE project_phases SET building_phase_id='bp_general_' || building_id`);
  await db.raw(`CREATE FUNCTION enforce_stage_building_phase() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      -- Stages are inserted from several places (sample project, proposal conversion,
      -- programme apply, building clone). A stage with no phase is invisible on the
      -- Stages page, so every new stage without one joins the building's General phase.
      IF TG_OP = 'INSERT' AND NEW.building_phase_id IS NULL THEN
        SELECT id INTO NEW.building_phase_id FROM building_phases
          WHERE project_id=NEW.project_id AND building_id=NEW.building_id AND lower(name)='general' LIMIT 1;
        IF NEW.building_phase_id IS NULL THEN
          INSERT INTO building_phases(id,project_id,building_id,name)
            VALUES('bp_' || gen_random_uuid(), NEW.project_id, NEW.building_id, 'General') ON CONFLICT DO NOTHING;
          SELECT id INTO NEW.building_phase_id FROM building_phases
            WHERE project_id=NEW.project_id AND building_id=NEW.building_id AND lower(name)='general' LIMIT 1;
        END IF;
      END IF;
      IF NEW.building_phase_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM building_phases p WHERE p.id=NEW.building_phase_id
        AND p.project_id=NEW.project_id AND (p.building_id IS NULL OR p.building_id=NEW.building_id)) THEN
        RAISE EXCEPTION 'Building phase belongs to another project or building' USING ERRCODE='23503';
      END IF; RETURN NEW;
    END $$`);
  await db.raw("CREATE TRIGGER stage_building_phase_scope BEFORE INSERT OR UPDATE ON project_phases FOR EACH ROW EXECUTE FUNCTION enforce_stage_building_phase()");
  await db.raw("CREATE SEQUENCE contract_reference_seq");
  await db.schema.alterTable("project_contracts", (t) => {
    t.string("reference").notNullable().defaultTo(db.raw("'CON-' || to_char(CURRENT_DATE,'YYYY') || '-' || lpad(nextval('contract_reference_seq')::text,6,'0')"));
    t.unique(["project_id", "reference"]);
  });
  await db.schema.alterTable("payment_ledger", (t) => {
    t.string("proof_file_id").nullable().references("id").inTable("uploaded_files").onDelete("SET NULL");
    t.string("created_by_id").nullable().references("id").inTable("user").onDelete("SET NULL");
    t.timestamp("created_at", { useTz: true }).nullable();
  });
  await db.raw("ALTER TABLE payment_ledger ALTER COLUMN created_at SET DEFAULT now()");
  await db.schema.alterTable("project_transactions", (t) => t.string("proof_file_id").nullable().references("id").inTable("uploaded_files").onDelete("SET NULL"));
  await db.schema.alterTable("purchase_orders", (t) => t.jsonb("attachment_file_ids").notNullable().defaultTo("[]"));
  await db.schema.alterTable("purchase_order_items", (t) => { t.string("unit", 40).nullable(); t.jsonb("image_file_ids").notNullable().defaultTo("[]"); });
  await db.schema.createTable("purchase_order_receipts", (t) => {
    t.string("id").primary();
    t.string("purchase_order_id").notNullable().references("id").inTable("purchase_orders").onDelete("CASCADE");
    t.jsonb("lines").notNullable(); t.jsonb("attachment_file_ids").notNullable().defaultTo("[]");
    t.text("note").nullable(); t.date("received_at").notNullable();
    t.string("created_by_id").nullable().references("id").inTable("user").onDelete("SET NULL");
    t.timestamp("created_at", { useTz: true }).notNullable().defaultTo(db.fn.now());
  });
  await db.schema.alterTable("change_requests", (t) => t.jsonb("attachment_file_ids").notNullable().defaultTo("[]"));
  await db.schema.alterTable("change_request_comments", (t) => {
    t.jsonb("attachment_file_ids").notNullable().defaultTo("[]");
    t.string("parent_id").nullable().references("id").inTable("change_request_comments").onDelete("RESTRICT");
  });
  await db.schema.alterTable("project_invoices", (t) => t.string("vendor_phone", 60).nullable());
}

export async function down(db: Knex): Promise<void> {
  await db.schema.alterTable("project_invoices", (t) => t.dropColumn("vendor_phone"));
  await db.schema.alterTable("change_request_comments", (t) => { t.dropColumn("parent_id"); t.dropColumn("attachment_file_ids"); });
  await db.schema.alterTable("change_requests", (t) => t.dropColumn("attachment_file_ids"));
  await db.schema.dropTable("purchase_order_receipts");
  await db.schema.alterTable("purchase_order_items", (t) => { t.dropColumn("unit"); t.dropColumn("image_file_ids"); });
  await db.schema.alterTable("purchase_orders", (t) => t.dropColumn("attachment_file_ids"));
  await db.schema.alterTable("project_transactions", (t) => t.dropColumn("proof_file_id"));
  await db.schema.alterTable("payment_ledger", (t) => { t.dropColumn("proof_file_id"); t.dropColumn("created_by_id"); t.dropColumn("created_at"); });
  await db.schema.alterTable("project_contracts", (t) => t.dropColumn("reference"));
  await db.raw("DROP SEQUENCE contract_reference_seq");
  await db.raw("DROP TRIGGER stage_building_phase_scope ON project_phases");
  await db.raw("DROP FUNCTION enforce_stage_building_phase()");
  await db.schema.alterTable("project_phases", (t) => { t.dropColumn("building_phase_id"); t.dropColumn("baseline_recorded_at"); t.dropColumn("baseline_start_date"); t.dropColumn("baseline_end_date"); t.dropColumn("created_by_id"); });
  await db.schema.dropTable("building_phases");
}
