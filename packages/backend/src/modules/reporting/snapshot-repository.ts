import type { Knex } from "knex";
import type { ProjectInfoRow, PhaseRow } from "./types.ts";
const HEALTH_TREND_LIMIT = 30;
export function reportingSnapshotRepository(db: Knex) {
  return { async load(projectId: string, recentCutoff: string, allowed: ReadonlySet<string>, taskReaderId?: string) {
    const [project, programmePhasing, milestoneAgg, escrowRow, changeApproved, changePending, phases, pendingApprovals, expiringPermits, overdueActivities, upcomingKeyDates, missedKeyDates, riskOpen, riskHigh, trendRows, inspections, recentUpdates, latestUpdate, recentDailyLogs, lateMaterialOrders, pendingMaterialApprovals, projectDates, eotPosition, delayedActivities, timelineShift, overdueRfis, overdueTasks, expiredPermits, expiringSoonPermits] = await Promise.all([
allowed.has("project") ? db<ProjectInfoRow>("projects")
        .select("name", "status", "currency", "progress_percent")
        .where({ id: projectId })
        .first() : Promise.resolve(undefined),
allowed.has("programmePhasing") ? db("programme_cost_phasing")
        .where({ project_id: projectId })
        .where(
          "programme_version",
          db("programme_cost_phasing")
            .where({ project_id: projectId })
            .max("programme_version"),
        )
        .orderBy("period", "asc")
        .select<{ period: string; planned_cost: string }[]>(
          "period",
          "planned_cost",
        ) : Promise.resolve([]),
allowed.has("milestoneAgg") ? db("milestone_payments")
        .where({ project_id: projectId })
        .select("status")
        .count<{ status: string; count: string }[]>("id as count")
        .groupBy("status") : Promise.resolve([]),
allowed.has("escrowRow") ? db("project_finances")
        .where({ project_id: projectId })
        .select("retention_held")
        .first<{ retention_held: string } | undefined>() : Promise.resolve(undefined),
allowed.has("changeApproved") ? db("change_requests")
        .where({ project_id: projectId, status: "Approved" })
        .sum<{ sum: string | null }>("cost_impact as sum")
        .first() : Promise.resolve(undefined),
allowed.has("changePending") ? db("change_requests")
        .where({ project_id: projectId, status: "Submitted" })
        .sum<{ sum: string | null }>("cost_impact as sum")
        .first() : Promise.resolve(undefined),
allowed.has("phases") ? db<PhaseRow>("project_phases")
        .where({ project_id: projectId })
        .select("id", "name", "status", "progress_percent", "sort_order")
        .orderBy("sort_order", "asc") : Promise.resolve([]),
allowed.has("pendingApprovals") ? db("approvals")
        .where({ project_id: projectId, kind: "client" })
        .whereIn("status", ["Pending", "Resubmit"])
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined),
allowed.has("expiringPermits") ? db("permits")
        .where({ project_id: projectId })
        .whereIn("status", ["Applied", "Expired"])
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined),
allowed.has("overdueActivities") ? db("activities")
        .where({ project_id: projectId })
        .whereIn("status", ["Planned", "InProgress"])
        .where("planned_end_at", "<", db.fn.now())
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined),
allowed.has("upcomingKeyDates") ? db("key_dates")
        .where({ project_id: projectId })
        .whereNot("status", "Met")
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined),
allowed.has("missedKeyDates") ? db("key_dates")
        .where({ project_id: projectId })
        .where((q) =>
          q
            .where("status", "Missed")
            .orWhere((qq) =>
              qq.where("status", "Upcoming").andWhere("target_date", "<", db.fn.now()),
            ),
        )
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined),
allowed.has("riskOpen") ? db("risk_factors")
        .where({ project_id: projectId })
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined),
allowed.has("riskHigh") ? db("risk_factors")
        .where({ project_id: projectId, severity: "High" })
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined),
allowed.has("trendRows") ? db("project_ai_insights")
        .where({ project_id: projectId, status: "complete" })
        .whereNotNull("health_score")
        .orderBy("created_at", "desc")
        .limit(HEALTH_TREND_LIMIT)
        .select("health_score", "created_at") : Promise.resolve([]),
allowed.has("inspections") ? db("inspections")
        .where({ project_id: projectId })
        .select("status")
        .count<{ status: string; count: string }[]>("id as count")
        .groupBy("status") : Promise.resolve([]),
allowed.has("recentUpdates") ? db("project_updates")
        .where({ project_id: projectId })
        .where("created_at", ">=", recentCutoff)
        .count<{ count: string }>("* as count")
        .first() : Promise.resolve(undefined),
allowed.has("latestUpdate") ? db("project_updates")
        .where({ project_id: projectId })
        .max<{ last: string | null }>("created_at as last")
        .first() : Promise.resolve(undefined),
allowed.has("recentDailyLogs") ? db("daily_logs")
        .where({ project_id: projectId })
        .where("created_at", ">=", recentCutoff)
        .count<{ count: string }>("* as count")
        .first() : Promise.resolve(undefined),
allowed.has("lateMaterialOrders") ? db("material_orders")
        .where({ project_id: projectId })
        .whereNotIn("status", ["Delivered", "Cancelled", "Rejected"])
        .where((q) =>
          q
            .where("needed_by", "<", db.raw("to_char(now(), 'YYYY-MM-DD')"))
            .orWhereRaw("expected_delivery_at IS NOT NULL AND expected_delivery_at > needed_by"),
        )
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined),
allowed.has("pendingMaterialApprovals") ? db("approvals")
        .where({ project_id: projectId, kind: "material" })
        .whereIn("status", ["Pending", "Resubmit"])
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined),
allowed.has("projectDates") ? db("projects")
        .where({ id: projectId })
        .select("completion_date", "revised_completion_date")
        .first<{ completion_date: string | null; revised_completion_date: string | null } | undefined>() : Promise.resolve(undefined),
allowed.has("eotPosition") ? db("change_requests")
        .where({ project_id: projectId, type: "eot_only" })
        .select<Array<{ status: string; time_impact_days: number; days_awarded: number | null }>>(
          "status",
          "time_impact_days",
          "days_awarded",
        ) : Promise.resolve([]),
allowed.has("delayedActivities") ? db("activity_delays as d")
        .join("activities as a", "a.id", "d.activity_id")
        .where("a.project_id", projectId)
        .whereNull("d.resolved_at")
        .first<{ activities: string; days: string | null } | undefined>(
          db.raw("count(DISTINCT d.activity_id) as activities"),
          db.raw("COALESCE(SUM(d.days_lost), 0) as days"),
        ) : Promise.resolve(undefined),
allowed.has("timelineShift") ? db("activities")
        .where({ project_id: projectId })
        .whereNotNull("baseline_end_at")
        .first<{ shift: string | null } | undefined>(
          db.raw(
            "MAX(EXTRACT(EPOCH FROM (planned_end_at - baseline_end_at)) / 86400) as shift",
          ),
        ) : Promise.resolve([]),
allowed.has("overdueRfis") ? db("rfis")
        .where({ project_id: projectId })
        .whereNotIn("status", ["Answered", "Closed", "Void", "Draft"])
        .whereNotNull("due_date")
        .where("due_date", "<", db.raw("CURRENT_DATE"))
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined),
allowed.has("overdueTasks") ? db("tasks as t")
        .join("task_columns as c", "c.id", "t.column_id")
        .where("t.project_id", projectId)
        .modify((q) => { if (taskReaderId) q.where((own) => own.where("t.created_by_id", taskReaderId).orWhere("t.assignee_id", taskReaderId).orWhereExists(db("task_assignees as assigned").select(db.raw("1")).whereRaw("assigned.task_id = t.id").where("assigned.assignee_id", taskReaderId))); })
        .whereNot("c.status", "Done")
        .whereNotNull("t.due_date")
        .where("t.due_date", "<", db.raw("CURRENT_DATE"))
        .count<{ count: string }[]>("t.id as count")
        .first() : Promise.resolve(undefined),
allowed.has("expiredPermits") ? db("permits")
        .where({ project_id: projectId })
        .where((q) =>
          q
            .where("status", "Expired")
            .orWhere((qq) =>
              qq
                .whereNot("status", "Rejected")
                .whereNotNull("expiry_date")
                .where("expiry_date", "<", db.raw("CURRENT_DATE")),
            ),
        )
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined),
allowed.has("expiringSoonPermits") ? db("permits")
        .where({ project_id: projectId })
        .whereNotIn("status", ["Expired", "Rejected"])
        .whereNotNull("expiry_date")
        .where("expiry_date", ">=", db.raw("CURRENT_DATE"))
        .where("expiry_date", "<=", db.raw("CURRENT_DATE + 30"))
        .count<{ count: string }[]>("id as count")
        .first() : Promise.resolve(undefined)
]);
return { project, programmePhasing, milestoneAgg, escrowRow, changeApproved, changePending, phases, pendingApprovals, expiringPermits, overdueActivities, upcomingKeyDates, missedKeyDates, riskOpen, riskHigh, trendRows, inspections, recentUpdates, latestUpdate, recentDailyLogs, lateMaterialOrders, pendingMaterialApprovals, projectDates, eotPosition, delayedActivities, timelineShift, overdueRfis, overdueTasks, expiredPermits, expiringSoonPermits };
} };
}
