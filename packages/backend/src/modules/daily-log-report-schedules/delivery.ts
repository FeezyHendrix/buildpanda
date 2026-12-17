import { BadRequestError } from "../../lib/errors.ts";
import { generateId } from "../../lib/ids.ts";
import { captureBug } from "../../lib/sentry.ts";
import { rangeLabel, scheduledReportEmail } from "./email.ts";
import { FREQUENCY_KIND, FREQUENCY_LABEL, toDelivery, toSchedule } from "./mappers.ts";
import { missedLogging } from "./missed.ts";
import type { ReportScheduleRepository } from "./repository.ts";
import { schedulePeople } from "./service.ts";
import type {
  DeliveryRecipient,
  DeliveryTrigger,
  ReportActor,
  ReportBuilders,
  ReportDelivery,
  ReportFile,
  ReportSchedule,
  ReportWindow,
  ScheduleProject,
} from "./types.ts";
import { dueWindow, siteNow, windowUpTo } from "./window.ts";

interface DeliveryOptions {
  appUrl: string;
  timeZone: string;
  now: () => Date;
  log: { error(obj: object, msg: string): void; info(obj: object, msg: string): void };
}

export function reportDeliveryService(repo: ReportScheduleRepository, builders: ReportBuilders, opts: DeliveryOptions) {
  async function buildFile(project: ScheduleProject, schedule: ReportSchedule, window: ReportWindow, actor: ReportActor | null): Promise<ReportFile> {
    if (window.from === window.to) {
      try {
        return await builders.dailyPdf(project.id, window.to);
      } catch (err) {
        // A project with several buildings has no single daily sheet; the period report covers them all.
        if (!(err instanceof BadRequestError)) throw err;
      }
    }
    return builders.periodDocx(
      project.id,
      { ...window, rangeLabel: rangeLabel(window), label: FREQUENCY_LABEL[schedule.frequency], kind: FREQUENCY_KIND[schedule.frequency] },
      actor,
    );
  }

  async function deliver(
    project: ScheduleProject,
    schedule: ReportSchedule,
    window: ReportWindow,
    trigger: DeliveryTrigger,
    actor: ReportActor | null,
  ): Promise<ReportDelivery> {
    const [people, days] = await Promise.all([
      schedulePeople(repo, project),
      builders.listDays(project.id, window.from, window.to),
    ]);
    const byId = new Map(people.map((p) => [p.userId, p]));
    const contributors = schedule.contributorIds.flatMap((id) => (byId.has(id) ? [{ userId: id, name: byId.get(id)!.name }] : []));
    const missed = missedLogging(contributors, days, window, schedule.siteWeekdays);
    // Counted as the period report counts them, so the email and the document agree.
    const daysLogged = new Set(days.map((d) => d.logDate)).size;

    // Someone removed from the project since the schedule was saved no longer receives it.
    const recipients = new Map<string, DeliveryRecipient>();
    for (const id of schedule.recipientIds) {
      const person = byId.get(id);
      if (person) recipients.set(person.email.toLowerCase(), { email: person.email, name: person.name, userId: id, sent: false });
    }
    for (const email of schedule.externalEmails) {
      if (!recipients.has(email)) recipients.set(email, { email, name: email, userId: null, sent: false });
    }

    let file: ReportFile | null = null;
    let error: string | null = null;
    try {
      if (daysLogged > 0) file = await buildFile(project, schedule, window, actor);
      const label = FREQUENCY_LABEL[schedule.frequency];
      const email = scheduledReportEmail({
        projectName: project.name,
        projectUrl: `${opts.appUrl.replace(/\/+$/, "")}/project/${project.id}/daily-log`,
        label,
        window,
        daysLogged,
        missed,
        attached: file !== null,
      });
      for (const recipient of recipients.values()) {
        try {
          await builders.sendEmail({ to: recipient.email, toName: recipient.name, ...email, attachments: file ? [file] : [] });
          recipient.sent = true;
        } catch (err) {
          opts.log.error({ err, projectId: project.id }, "Scheduled daily log report email failed");
        }
      }
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
      opts.log.error({ err, projectId: project.id }, "Scheduled daily log report could not be built");
      captureBug(err, { tags: { area: "daily_log_report_schedule" }, extra: { projectId: project.id } });
    }

    const list = [...recipients.values()];
    const sentCount = list.filter((r) => r.sent).length;
    const status = sentCount === 0 ? "failed" : sentCount === list.length ? "sent" : "partial";
    const row = {
      id: generateId("dlrd"),
      project_id: project.id,
      range_from: window.from,
      range_to: window.to,
      trigger,
      status,
      recipients: list,
      missed,
      days_logged: daysLogged,
      file_name: file?.name ?? null,
      error: error ?? (list.length === 0 ? "Nobody is set to receive the report." : null),
      sent_by_id: actor?.id ?? null,
    } as const;
    await repo.insertDelivery(row);
    return toDelivery({ ...row, recipients: list, missed, sent_at: opts.now(), sent_by_name: actor?.name ?? null });
  }

  /** Sends every report that has fallen due. Runs every few minutes. */
  async function sweep(): Promise<{ due: number; sent: number }> {
    const now = opts.now();
    const rows = await repo.activeSchedules();
    let due = 0;
    let sent = 0;
    for (const row of rows) {
      const schedule = toSchedule(row);
      const window = dueWindow(schedule, now, opts.timeZone, schedule.lastSentFor);
      if (!window) continue;
      due++;
      if (!(await repo.claim(row.id, window.to))) continue;
      const project = await repo.project(row.project_id);
      if (!project) continue;
      try {
        const delivery = await deliver(project, schedule, window, "schedule", null);
        if (delivery.status !== "failed") sent++;
      } catch (err) {
        opts.log.error({ err, projectId: row.project_id }, "Scheduled daily log report failed");
        captureBug(err, { tags: { area: "daily_log_report_schedule" }, extra: { projectId: row.project_id } });
      }
    }
    return { due, sent };
  }

  /** Sends what the schedule would cover if it went out today, without moving the schedule on. */
  async function sendNow(projectId: string, actor: ReportActor): Promise<ReportDelivery> {
    const [project, row] = await Promise.all([repo.project(projectId), repo.byProject(projectId)]);
    if (!project || !row) throw new BadRequestError("Save the report schedule first.");
    const schedule = toSchedule(row);
    const today = siteNow(opts.now(), opts.timeZone).date;
    return deliver(project, schedule, windowUpTo(schedule, today), "manual", actor);
  }

  return { deliver, sweep, sendNow };
}

export type ReportDeliveryService = ReturnType<typeof reportDeliveryService>;
