import type { Knex } from "knex";
import type { ProgressSnapshotRow } from "./types.ts";

type NewSnapshot = Omit<ProgressSnapshotRow, "recorded_on"> & { recorded_on: string };

export function progressRepository(db: Knex) {
  return {
    /** One reading per project per day: a later change the same day replaces it. */
    async upsertSnapshot(row: NewSnapshot): Promise<void> {
      await db("project_progress_snapshots")
        .insert(row)
        .onConflict(["project_id", "recorded_on"])
        .merge(["percent", "basis", "stage_count"]);
    },
    latestOnOrBefore(projectId: string, date: string): Promise<ProgressSnapshotRow | undefined> {
      return db<ProgressSnapshotRow>("project_progress_snapshots")
        .where({ project_id: projectId })
        .where("recorded_on", "<=", date)
        .orderBy("recorded_on", "desc")
        .select("id", "project_id", db.raw("to_char(recorded_on, 'YYYY-MM-DD') as recorded_on"), "percent", "basis", "stage_count")
        .first() as Promise<ProgressSnapshotRow | undefined>;
    },
    async hasAny(projectId: string): Promise<boolean> {
      return Boolean(await db("project_progress_snapshots").where({ project_id: projectId }).first("id"));
    },
  };
}

export type ProgressRepository = ReturnType<typeof progressRepository>;
