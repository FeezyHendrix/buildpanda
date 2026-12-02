import type { Knex } from "knex";
import type { TakeoffDocumentRow } from "./document-types.ts";

export type TakeoffDocumentsRepository = ReturnType<typeof takeoffDocumentsRepository>;

type NewDocument = Omit<TakeoffDocumentRow, "created_at" | "updated_at" | "refreshed_at" | "edited_by">;

// pg turns a JS array into a Postgres array literal, which jsonb rejects, so
// the two jsonb columns go in as text.
const json = (value: unknown) => JSON.stringify(value) as never;

export function takeoffDocumentsRepository(db: Knex) {
  return {
    listByTakeoff: (takeoffId: string) => db<TakeoffDocumentRow>("takeoff_documents").where({ takeoff_id: takeoffId }).orderBy("created_at", "desc"),

    byId: (id: string, takeoffId: string) => db<TakeoffDocumentRow>("takeoff_documents").where({ id, takeoff_id: takeoffId }).first(),

    insert: async (row: NewDocument) => {
      const [inserted] = await db<TakeoffDocumentRow>("takeoff_documents")
        .insert({ ...row, columns: json(row.columns), sections: json(row.sections) })
        .returning("*");
      return inserted!;
    },

    update: async (id: string, patch: Partial<Pick<TakeoffDocumentRow, "title" | "intro" | "notes" | "edited_by">>) => {
      const [updated] = await db<TakeoffDocumentRow>("takeoff_documents")
        .where({ id })
        .update({ ...patch, updated_at: db.fn.now() })
        .returning("*");
      return updated!;
    },

    // new figures for the same structure: the lines and the moment they were taken move together
    replaceSections: async (id: string, sections: TakeoffDocumentRow["sections"], editedBy: string) => {
      const [updated] = await db<TakeoffDocumentRow>("takeoff_documents")
        .where({ id })
        .update({ sections: json(sections), edited_by: editedBy, refreshed_at: db.fn.now(), updated_at: db.fn.now() })
        .returning("*");
      return updated!;
    },

    remove: (id: string, takeoffId: string) => db<TakeoffDocumentRow>("takeoff_documents").where({ id, takeoff_id: takeoffId }).delete(),
  };
}
