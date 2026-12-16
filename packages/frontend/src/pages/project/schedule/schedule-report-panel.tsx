import { MetricCard } from "@/components/molecules/metric-card";
import type { ScheduleReport } from "./schedule-utils";

/**
 * The chart's four figures. The completion position is a fact about the project,
 * not something the chart may work out for itself: the timeline shift and the
 * projected end come from the same reporting snapshot the overview reads, so the
 * two pages can never give a PM two answers to the same question.
 */
export function ScheduleReportPanel({
  report,
  loggedToday,
  timelineShiftDays,
  projectedEndDate,
  workItems,
  timelineShiftStatus,
}: {
  report: ScheduleReport;
  /** Daily logs dated today. */
  loggedToday: number;
  /** Signed working-day shift off the baseline programme; null until loaded. */
  timelineShiftDays: number | null;
  projectedEndDate: string | null;
  workItems?: { total: number; completed: number; remaining: number };
  timelineShiftStatus?: "on_schedule" | "behind" | "ahead";
}) {
  // The server's figures when the snapshot has them; the chart's own count until it loads.
  const total = workItems?.total ?? report.activityCount;
  const completed = workItems?.completed ?? report.completedActivities;
  const remaining = workItems?.remaining ?? Math.max(0, total - completed);
  const shift = timelineShiftDays ?? 0;
  const behind = (timelineShiftStatus ?? (shift > 0 ? "behind" : shift < 0 ? "ahead" : "on_schedule")) === "behind";
  const end = projectedEndDate ? new Date(projectedEndDate) : null;
  const endValid = end !== null && !Number.isNaN(end.getTime());

  return (
    <section aria-label="Schedule report" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <MetricCard
        label="Work Items"
        value={`${completed}/${total}`}
        helperText={total === 0 ? "No work items yet" : remaining > 0 ? `${remaining} still to complete` : "All complete"}
      />
      <MetricCard label="Daily Logs" value={loggedToday} helperText="Logged today" />
      {/* colour only when the programme has actually moved: a job on its baseline needs no signal */}
      <MetricCard
        label="Timeline Shift"
        value={timelineShiftDays === null ? "—" : `${shift}d`}
        {...(timelineShiftDays !== null && shift !== 0
          ? { trend: { label: behind ? "Behind the baseline" : "Ahead of the baseline", direction: behind ? "down" as const : "up" as const, tone: behind ? "negative" as const : "positive" as const } }
          : { helperText: timelineShiftDays === null ? "Loading the programme" : "On the baseline" })}
      />
      <MetricCard
        label="Projected End"
        value={endValid ? end.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "—"}
        helperText={endValid ? `${end.getFullYear()}, after approved extensions` : "After approved extensions of time"}
      />
    </section>
  );
}

ScheduleReportPanel.displayName = "ScheduleReportPanel";
