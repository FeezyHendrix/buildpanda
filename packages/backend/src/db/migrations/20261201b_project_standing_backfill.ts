import type { Knex } from "knex";

// projects.risk and projects.health_score were written once at creation
// ("Low", 0) and never again. From now on the risk register and the Panda AI
// analysis keep them current; this brings existing projects into line.
// projects.status follows the programme and is corrected the next time a
// project's progress is read or changed.
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    UPDATE projects p SET risk = CASE
      WHEN EXISTS (SELECT 1 FROM risk_factors r WHERE r.project_id = p.id AND r.status = 'open' AND r.severity = 'High') THEN 'High'
      WHEN EXISTS (SELECT 1 FROM risk_factors r WHERE r.project_id = p.id AND r.status = 'open' AND r.severity = 'Medium') THEN 'Medium'
      ELSE 'Low' END
  `);
  await knex.raw(`
    UPDATE projects p SET health_score = latest.health_score
    FROM (
      SELECT DISTINCT ON (project_id) project_id, health_score
      FROM project_ai_insights
      WHERE status = 'complete' AND health_score IS NOT NULL
      ORDER BY project_id, created_at DESC
    ) latest
    WHERE latest.project_id = p.id
  `);
}

// The earlier values were placeholders, so there is nothing to restore.
export async function down(): Promise<void> {}
