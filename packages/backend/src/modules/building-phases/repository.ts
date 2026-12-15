import type { Knex } from "knex";
import type { BuildingPhaseRow } from "./types.ts";
export function buildingPhasesRepository(db: Knex) {
  const aggregate = () => db("building_phases as p").leftJoin("project_phases as s", "s.building_phase_id", "p.id").groupBy("p.id")
    .select("p.*").count("s.id as stage_count").select(db.raw("coalesce(avg(CASE WHEN s.status='Done' THEN 100 ELSE s.progress_percent END),0) as progress"))
    .select(db.raw("count(*) filter(where s.status='Done') as done, count(*) filter(where s.status='InProgress') as active"));
  return {
    list(projectId: string, buildingId?: string): Promise<BuildingPhaseRow[]> {
      return aggregate().where("p.project_id", projectId).modify((q) => { if (buildingId) q.where((scope) => scope.where("p.building_id", buildingId).orWhereNull("p.building_id")); }).orderBy("p.sort_order").orderBy("p.name");
    },
    find(projectId: string, id: string): Promise<BuildingPhaseRow | undefined> { return aggregate().where({ "p.project_id": projectId, "p.id": id }).first<BuildingPhaseRow>(); },
    async create(row: Omit<BuildingPhaseRow, "stage_count" | "progress" | "done" | "active">) { await db.transaction(async (trx) => { await trx("building_phases").insert(row); }); },
    async rename(projectId: string, id: string, name: string) { await db.transaction(async (trx) => { await trx("building_phases").where({ project_id: projectId, id }).update({ name, updated_at: trx.fn.now() }); }); },
    async ensureGeneral(row: Omit<BuildingPhaseRow, "stage_count" | "progress" | "done" | "active">) {
      return db.transaction(async (trx) => {
        await trx("projects").where({ id: row.project_id }).forUpdate().first("id");
        const existing = await trx("building_phases").where({ project_id: row.project_id, building_id: row.building_id }).whereRaw("lower(name)='general'").first();
        if (existing) return existing.id as string;
        await trx("building_phases").insert(row); return row.id;
      });
    },
    async removeIfEmpty(projectId: string, id: string) {
      return db.transaction(async (trx) => {
        await trx("building_phases").where({ project_id: projectId, id }).forUpdate().first("id");
        if (await trx("project_phases").where({ building_phase_id: id }).first("id")) return false;
        return Boolean(await trx("building_phases").where({ project_id: projectId, id }).delete());
      });
    },
  };
}
export type BuildingPhasesRepository = ReturnType<typeof buildingPhasesRepository>;
