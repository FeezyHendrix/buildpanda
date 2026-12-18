import type { WorkingCalendar } from "@buildpanda/gantt";
import { MetricCard } from "@/components/molecules/metric-card";
import { workingDaysBetween } from "./schedule-engine";
import type { ScheduleReport } from "./schedule-utils";

const short = (date: Date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * The contract completion date beside the programme's own finish, so the two
 * dates a PM is asked about are never shown without the gap between them.
 */
function CompletionCard({ contractEndDate, programmeFinish, calendar }: { contractEndDate: string | null; programmeFinish: string | null; calendar: WorkingCalendar }) {
  const contract = contractEndDate ? new Date(contractEndDate) : null;
  const finish = programmeFinish ? new Date(`${programmeFinish}T00:00:00Z`) : null;
  if (!contract || Number.isNaN(contract.getTime())) {
    return (
      <MetricCard
        label="Programme finish"
        value={finish ? finish.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : "—"}
        helperText={finish ? `${finish.getUTCFullYear()}. No contract completion date is set.` : "No activities are scheduled yet."}
      />
    );
  }
  const gap = programmeFinish ? workingDaysBetween(calendar, contract.toISOString().slice(0, 10), programmeFinish) : null;
  return (
    <MetricCard
      label="Contract completion"
      value={contract.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}
      {...(gap !== null && gap > 0 && finish
        ? { trend: { label: `Programme finishes ${short(finish)}, ${gap} working ${gap === 1 ? "day" : "days"} later`, direction: "down" as const, tone: "negative" as const } }
        : { helperText: finish ? `${contract.getUTCFullYear()}. The programme finishes ${short(finish)}, on time.` : `${contract.getUTCFullYear()}, after approved extensions` })}
    />
  );
}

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
  contractEndDate,
  programmeFinish,
  calendar,
  workItems,
  timelineShiftStatus,
}: {
  report: ScheduleReport;
  /** Daily logs dated today. */
  loggedToday: number;
  /** Signed working-day shift off the baseline programme; null until loaded. */
  timelineShiftDays: number | null;
  /** The contract completion date after approved extensions of time. */
  contractEndDate: string | null;
  /** The programme's scheduled finish, yyyy-mm-dd. */
  programmeFinish: string | null;
  calendar: WorkingCalendar;
  workItems?: { total: number; completed: number; remaining: number };
  timelineShiftStatus?: "on_schedule" | "behind" | "ahead";
}) {
  // The server's figures when the snapshot has them; the chart's own count until it loads.
  const total = workItems?.total ?? report.activityCount;
  const completed = workItems?.completed ?? report.completedActivities;
  const remaining = workItems?.remaining ?? Math.max(0, total - completed);
  const shift = timelineShiftDays ?? 0;
  const behind = (timelineShiftStatus ?? (shift > 0 ? "behind" : shift < 0 ? "ahead" : "on_schedule")) === "behind";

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
      <CompletionCard contractEndDate={contractEndDate} programmeFinish={programmeFinish} calendar={calendar} />
    </section>
  );
}

ScheduleReportPanel.displayName = "ScheduleReportPanel";
