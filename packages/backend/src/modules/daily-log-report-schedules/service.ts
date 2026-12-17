import { BadRequestError, NotFoundError } from "../../lib/errors.ts";
import { generateId } from "../../lib/ids.ts";
import { defaultSchedule, toDelivery, toSchedule } from "./mappers.ts";
import type { ReportScheduleRepository } from "./repository.ts";
import type { SaveScheduleInput, ScheduleProject, SchedulePerson, ScheduleView } from "./types.ts";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const MAX_EXTERNAL_EMAILS = 20;

/** Everyone who may be asked to log or to receive the report, once each. */
export async function schedulePeople(repo: ReportScheduleRepository, project: ScheduleProject): Promise<SchedulePerson[]> {
  const rows = await repo.people(project.id, project.organization_id, project.owner_id);
  const byId = new Map<string, SchedulePerson>();
  for (const row of rows) {
    const existing = byId.get(row.id);
    byId.set(row.id, {
      userId: row.id,
      name: row.name?.trim() || row.email,
      email: row.email,
      inWorkspace: Boolean(existing?.inWorkspace || row.in_workspace),
      onProject: Boolean(existing?.onProject || row.on_project),
    });
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function uniqueDays(days: number[]): number[] {
  return [...new Set(days)].sort((a, b) => a - b);
}

function validateTiming(input: SaveScheduleInput): void {
  if (input.siteWeekdays.length === 0) throw new BadRequestError("Choose at least one site day.");
  if ((input.frequency === "weekly" || input.frequency === "fortnightly") && input.sendWeekdays.length !== 1) {
    throw new BadRequestError("Choose the one day the report goes out.");
  }
  if (input.frequency === "custom" && input.sendWeekdays.length === 0) {
    throw new BadRequestError("Choose at least one day the report goes out.");
  }
}

function normaliseEmails(emails: string[]): string[] {
  const clean = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  const bad = clean.find((e) => !EMAIL_RE.test(e));
  if (bad) throw new BadRequestError(`${bad} is not an email address.`);
  if (clean.length > MAX_EXTERNAL_EMAILS) throw new BadRequestError(`Add at most ${MAX_EXTERNAL_EMAILS} outside email addresses.`);
  return clean;
}

export function reportScheduleService(repo: ReportScheduleRepository, deps: { today: () => string }) {
  async function projectOf(projectId: string): Promise<ScheduleProject> {
    const project = await repo.project(projectId);
    if (!project) throw new NotFoundError("Project");
    return project;
  }

  async function view(projectId: string): Promise<ScheduleView> {
    const project = await projectOf(projectId);
    const [row, people, deliveries] = await Promise.all([
      repo.byProject(projectId),
      schedulePeople(repo, project),
      repo.recentDeliveries(projectId, 10),
    ]);
    return {
      schedule: row ? toSchedule(row) : defaultSchedule(deps.today()),
      people,
      deliveries: deliveries.map(toDelivery),
    };
  }

  async function save(projectId: string, input: SaveScheduleInput, actorId: string): Promise<ScheduleView> {
    validateTiming(input);
    const project = await projectOf(projectId);
    const allowed = new Set((await schedulePeople(repo, project)).map((p) => p.userId));
    const contributorIds = [...new Set(input.contributorIds)];
    const recipientIds = [...new Set(input.recipientIds)];
    if ([...contributorIds, ...recipientIds].some((id) => !allowed.has(id))) {
      throw new BadRequestError("Only people in the workspace or on this project can be added.");
    }
    const externalEmails = normaliseEmails(input.externalEmails);
    if (input.frequency !== "off" && recipientIds.length + externalEmails.length === 0) {
      throw new BadRequestError("Add at least one person to receive the report.");
    }

    const sendWeekdays = uniqueDays(input.sendWeekdays);
    const existing = await repo.byProject(projectId);
    // A new rhythm starts counting its fortnights from today.
    const rhythmChanged = !existing
      || existing.frequency !== input.frequency
      || JSON.stringify(existing.send_weekdays) !== JSON.stringify(sendWeekdays);
    const startsOn = rhythmChanged || !existing ? deps.today() : String(existing.starts_on).slice(0, 10);

    await repo.upsert({
      id: existing?.id ?? generateId("dlrs"),
      project_id: projectId,
      frequency: input.frequency,
      send_weekdays: sendWeekdays,
      site_weekdays: uniqueDays(input.siteWeekdays),
      send_hour: input.sendHour,
      contributor_user_ids: contributorIds,
      recipient_user_ids: recipientIds,
      external_emails: externalEmails,
      starts_on: startsOn,
      updated_by_id: actorId,
      updated_at: new Date(),
    });
    return view(projectId);
  }

  return { view, save };
}

export type ReportScheduleService = ReturnType<typeof reportScheduleService>;
