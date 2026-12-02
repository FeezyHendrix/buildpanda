import type { Knex } from "knex";
export async function linkedMilestoneIds(db: Knex, projectId: string, stageId: string): Promise<string[]> {
  try {
    const [hasScheduleItem, hasPhaseTask] = await Promise.all([
      db.schema.hasColumn("milestone_payments", "schedule_item_id"),
      db.schema.hasColumn("project_phases", "programme_task_id"),
    ]);
    if (!hasScheduleItem || !hasPhaseTask) return [];
    const hasScheduleTask = await db.schema.hasColumn("estimate_payment_schedule", "programme_task_id");
    if (!hasScheduleTask) return [];
    const rows = await db("milestone_payments as m")
      .join("estimate_payment_schedule as s", "s.id", "m.schedule_item_id")
      .join("project_phases as p", "p.programme_task_id", "s.programme_task_id")
      .where("m.project_id", projectId)
      .andWhere("p.id", stageId)
      .select<{ id: string }[]>("m.id");
    return rows.map((r) => r.id);
  } catch {
    return [];
  }
}
