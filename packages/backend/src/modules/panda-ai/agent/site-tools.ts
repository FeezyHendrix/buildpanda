import { rfisRepository } from "../../rfis/repository.ts";
import { rfisService } from "../../rfis/service.ts";
import { notificationsRepository } from "../../notifications/repository.ts";
import { notificationsService } from "../../notifications/service.ts";
import { agentRepository } from "./repository.ts";
import { workRecordsRepository } from "./work-records.ts";
import { fn, round2, tool, type AgentTool } from "./tool-helpers.ts";
import { readableSections } from "./tool-permissions.ts";
import { diaryDates, shapeDiary } from "./diary.ts";
import { requiredString } from "./tool-input.ts";
import { assertCanManageOrgReference } from "../../../lib/authorization.ts";
import { reportScheduleRepository } from "../../daily-log-report-schedules/repository.ts";
import { reportScheduleService } from "../../daily-log-report-schedules/service.ts";
import { dayLabel } from "../../daily-log-report-schedules/email.ts";
import { activityProgressRepository } from "../../activity-progress/repository.ts";
import { toEvent } from "../../activity-progress/service.ts";
import { dailyLogRecordsRepository } from "../../daily-log-records/repository.ts";
import { toEscalation } from "../../daily-log-records/service.ts";
import { possibleDelaysRepository } from "../../possible-delays/repository.ts";
import { toPossibleDelay } from "../../possible-delays/service.ts";
import { buildActivityServices } from "../../activities/wiring.ts";
import { startReason } from "@buildpanda/gantt";

const WORK_RECORD_SECTIONS = [
  { key: "activity", resource: "schedule", action: "view" },
  { key: "delay", resource: "schedule", action: "view" },
  { key: "rfi", resource: "rfis", action: "view" },
  { key: "change_request", resource: "change-requests", action: "view" },
  { key: "risk", resource: "risks", action: "view" },
  { key: "inspection", resource: "inspections", action: "view" },
  { key: "material_order", resource: "materials", action: "view" },
] as const;

const OPEN_ITEM_SECTIONS = [
  { key: "rfis", resource: "rfis", action: "view" },
  { key: "approvals", resource: "approvals", action: "view" },
  { key: "materialApprovals", resource: "materials", action: "view" },
] as const;

export function siteTools(): AgentTool[] {
  return [
    tool(fn("find_work_records", "Find every record on the project whose text names a particular piece of work — a structure, a location, a chainage or an element such as 'culvert 1', 'ch 0+420', 'the retaining wall', 'kerbing'. It sweeps the records that DESCRIBE WORK in one call: activities, the delays logged against them, RFIs, change requests, risks, inspections and material orders, returning each match with its status, dates and notes. ALWAYS use this FIRST for 'what changed on X', 'what is the story on X', 'what happened with X', 'is there anything open on X', or any question that names a piece of work rather than a whole domain. Drawing markups are NOT where the history of a piece of work lives — do not answer these questions from get_drawing_markups. If this returns nothing, try a shorter or differently spelled term before telling the user there is no information.", {
      term: { type: "string", description: "The thing the user named, e.g. 'culvert 1', 'ch 0+420', 'asphalt', 'retaining wall'." },
    }, ["term"]), async (ctx, args) => {
      const internal = ctx.caller.project.ownerId === ctx.caller.user.id ||
        !!(ctx.caller.project.organizationId && ctx.caller.orgRoles.has(ctx.caller.project.organizationId));
      const repo = workRecordsRepository(ctx.db, !internal);
      const term = requiredString(args.term, 120, "term");
      // Only the domains this caller could fetch through the API are swept, so
      // the sweep can never be a side door onto records they may not read.
      const { allowed, withheld } = readableSections(ctx, WORK_RECORD_SECTIONS);
      // The phrase first, so "culvert 1" beats a loose word match; only if the
      // phrase finds nothing do the words go in separately.
      let hits = await repo.workRecords(ctx.projectId, [term], allowed);
      const words = term.split(/\s+/).filter((w) => w.length > 0);
      if (hits.length === 0 && words.length > 1) {
        hits = await repo.workRecords(ctx.projectId, words, allowed);
      }
      return {
        output: {
          term,
          matchCount: hits.length,
          searched: allowed,
          notPermitted: withheld,
          records: hits,
        },
      };
    }),

    tool(fn("get_risks", "Get the project risk register (risk factors by severity, status and mitigation). Risks are usually written against a specific location or structure, so use this for questions about risks, what could go wrong, and what is threatening a named piece of work."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const risks = await repo.risks(ctx.projectId);
      return { output: risks.map((r) => ({ title: r.title, description: r.description, severity: r.severity })) };
    }),

    tool(fn("get_daily_logs", "Get the site diary day by day: the weather and temperature, workers present against workers expected, hours worked, the written diary entries for the day, and — the point of a diary — WHICH ACTIVITIES the hours went on, with the hours logged against each. Use for 'summarise the site diary', 'what happened on site', 'what work was done this week', or recent progress. Always say what work was done from each day's `activities`, not only headcounts and weather. A day whose `isFuture` is true is dated AFTER today: it is a plan somebody wrote ahead, not a record of work done — report it separately as future-dated and never fold it into a week's totals. `totals` is already computed over recorded (non-future, non-voided) days only; quote it rather than adding the rows up yourself.", { limit: { type: "number", description: "How many recent logs (default 10)" } }), async (ctx, args) => {
      const repo = agentRepository(ctx.db);
      const limit = Math.min(Math.max(Number(args.limit ?? 10), 1), 30);
      const today = new Date().toISOString().slice(0, 10);
      const logs = await repo.dailyLogs(ctx.projectId, limit);
      const dates = diaryDates(logs);
      const [hours, entries] = await Promise.all([
        repo.dailyLogActivityHours(ctx.projectId, dates),
        repo.dailyLogEntries(ctx.projectId, dates),
      ]);
      return { output: shapeDiary(logs, hours, entries, today) };
    }),

    tool(fn("get_daily_log_report_schedule", "Get the project's scheduled daily log report: how often it goes out (off, daily, weekly, fortnightly, monthly or on chosen days) and at what hour, the site days, WHO MUST WRITE THE DAILY LOG, who receives the report (people, and how many outside email addresses), and the recent sends, each with the days it covered, how many people received it, and who missed logging on which site days. Use for 'who has not been logging', 'who gets the site report', 'when does the weekly report go out'."), async (ctx) => {
      // The schedule is the company's business, as on its settings page.
      const project = ctx.caller.project;
      try {
        assertCanManageOrgReference({ ownerId: project.ownerId, organizationId: project.organizationId }, { userId: ctx.caller.user.id, orgRoles: ctx.caller.orgRoles, projectMemberships: ctx.caller.projectMemberships });
      } catch {
        return { output: { error: "Only the contractor's managers can see the daily log report schedule." } };
      }
      const today = new Date().toISOString().slice(0, 10);
      const view = await reportScheduleService(reportScheduleRepository(ctx.db), { today: () => today }).view(ctx.projectId);
      const nameOf = new Map(view.people.map((p) => [p.userId, p.name]));
      const days = (list: number[]) => list.map((d) => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d - 1]);
      const s = view.schedule;
      return {
        output: {
          frequency: s.frequency,
          sendDays: s.frequency === "off" ? [] : s.frequency === "daily" ? days(s.siteWeekdays) : s.frequency === "monthly" ? ["Last day of the month"] : days(s.sendWeekdays),
          sendHour: `${String(s.sendHour).padStart(2, "0")}:00`,
          siteDays: days(s.siteWeekdays),
          mustLog: s.contributorIds.map((id) => nameOf.get(id) ?? "Someone no longer on the project"),
          receivers: s.recipientIds.map((id) => nameOf.get(id) ?? "Someone no longer on the project"),
          outsideEmailCount: s.externalEmails.length,
          lastSentAt: s.lastSentAt,
          recentSends: view.deliveries.slice(0, 5).map((d) => ({
            covers: `${d.rangeFrom} to ${d.rangeTo}`,
            status: d.status,
            receivedBy: d.recipientCount,
            daysLogged: d.daysLogged,
            missed: d.missed.map((m) => ({ name: m.name, days: m.dates.map((date) => dayLabel(date)) })),
          })),
        },
      };
    }),

    tool(fn("get_activity_progress", "How the project turns its daily logs into activity percentages (method: Panda AI reading the entries, quantity done against planned, or hours logged against planned) and the most recent changes to activity percentages, each with the activity, before and after, its source (panda_ai, quantity, hours, or manual for a person's edit), the log date, who wrote the log, and the words in the entry it was read from. Use for 'why is blockwork at 60%', 'what moved progress this week', 'who changed the roof to complete'.", { activity: { type: "string", description: "Optional words from an activity name to narrow the list" } }), async (ctx, args) => {
      const repo = activityProgressRepository(ctx.db);
      const [settings, rows] = await Promise.all([repo.settings(ctx.projectId), repo.events(ctx.projectId, 60)]);
      const filter = typeof args.activity === "string" ? args.activity.toLowerCase().trim() : "";
      const changes = rows.map(toEvent).filter((e) => !filter || (e.activityName ?? "").toLowerCase().includes(filter)).slice(0, 25);
      return {
        output: {
          method: settings?.method ?? "ai_log",
          changes: changes.map((e) => ({ activity: e.activityName, from: e.percentBefore, to: e.percentAfter, source: e.source, logDate: e.logDate, by: e.actorName, quantityDone: e.quantityDone, words: e.evidence, at: e.createdAt })),
        },
      };
    }),

    tool(fn("get_escalations_and_visitors", "Get the issues escalated from the daily logs and the site visitors. Escalations are issues the site team raised above site level, each with who raised it, who it went to (no one named means the project managers), whether it is urgent, and whether it is open or resolved with the resolution note. Visitors are people who came to site, with their company, purpose and times. Use for 'what has the site escalated', 'what is still open from site', 'who visited site this week', 'did the engineer come'.", { days: { type: "number", description: "How many days back for visitors and resolved escalations (default 14)" } }), async (ctx, args) => {
      const repo = dailyLogRecordsRepository(ctx.db);
      const days = Math.min(Math.max(Number(args.days ?? 14), 1), 90);
      const from = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
      const [escalations, visitors] = await Promise.all([repo.listEscalations(ctx.projectId), repo.visitorsSince(ctx.projectId, from)]);
      const shaped = escalations.map(toEscalation).filter((e) => e.status === "open" || e.logDate >= from);
      return {
        output: {
          openEscalations: shaped.filter((e) => e.status === "open").map((e) => ({ issue: e.title, details: e.details, urgent: e.priority === "urgent", raisedBy: e.raisedByName, to: e.escalatedToName ?? "Project managers", logDate: e.logDate })),
          resolvedEscalations: shaped.filter((e) => e.status === "resolved").map((e) => ({ issue: e.title, raisedBy: e.raisedByName, resolvedBy: e.resolvedByName, resolution: e.resolution, resolvedAt: e.resolvedAt, logDate: e.logDate })),
          visitors: visitors.map((v) => ({ name: v.name, company: v.company, purpose: v.purpose, timeIn: v.time_in, timeOut: v.time_out, date: v.log_date })),
        },
      };
    }),

    tool(fn("get_possible_delays", "Get the delays Panda AI read in the daily logs that a schedule manager has to confirm or dismiss, and the recent decisions. Each has the activity that was held up, the reason, a one-line summary, the exact words from the log, who wrote it, the log date, the days lost when the log states them, and its status (pending, confirmed into the delay register, or dismissed). Use for 'what held the job up this week', 'are there delays we have not recorded', 'what is waiting for my decision on the programme'. Confirmed delays are in the delay register; use find_work_records for those."), async (ctx) => {
      const rows = await possibleDelaysRepository(ctx.db).list(ctx.projectId);
      return {
        output: rows.slice(0, 40).map(toPossibleDelay).map((d) => ({ activity: d.activityName, reason: d.reasonName, summary: d.summary, words: d.evidence, writtenBy: d.writtenBy, logDate: d.logDate, daysLost: d.daysLost, status: d.status, decidedBy: d.decidedByName })),
      };
    }),

    tool(fn("get_critical_path", "Get the programme as a schedule: the planned finish of the project, the activities on the critical path (no float, so any slip moves the finish), the activities with the least float, and the activities whose dates no longer follow their links. Float is in working days. Each activity says why it starts when it does (startsBecause). Use for 'what is on the critical path', 'why does X start then', 'what can slip without delaying handover', 'how much float does X have', 'if X is late does the finish move', and before saying whether a delay entitles an extension of time."), async (ctx) => {
      const programme = await buildActivityServices(ctx.db).scheduler.compute(ctx.projectId);
      if (!programme) return { output: { message: "The programme has no activities yet." } };
      const names = new Map(programme.rows.map((row) => [row.id, row.name]));
      const tasks = programme.result.tasks.filter((t) => !t.summary);
      const named = (t: (typeof tasks)[number]) => ({ activity: names.get(t.id), start: t.start, finish: t.finish, totalFloatDays: t.totalFloat, freeFloatDays: t.freeFloat, startsBecause: startReason(t.driver, (id) => names.get(id)) });
      return {
        output: {
          projectStart: programme.result.projectStart,
          projectFinish: programme.result.projectFinish,
          critical: tasks.filter((t) => t.critical).map(named).slice(0, 60),
          leastFloat: tasks.filter((t) => !t.critical).sort((a, b) => a.totalFloat - b.totalFloat).slice(0, 15).map(named),
          outOfStep: programme.outOfStep.map((row) => row.name).slice(0, 20),
          problems: programme.result.problems.map((p) => ({ activity: names.get(p.taskId), problem: p.message })).slice(0, 20),
        },
      };
    }),

    tool(fn("get_inspections", "Get project inspections: the independent inspection service BuildPanda carries out on the client's request. Returns the service status (Requested / Scheduled / Attended / Reported / Cancelled), the assigned BuildPanda inspector, the contractor being inspected, the pass/fail outcome and any findings."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const inspections = await repo.inspections(ctx.projectId);
      return { output: inspections.map((i) => ({ title: i.title, category: i.category, status: i.status, serviceStatus: i.service_status, riskLevel: i.risk_level, scheduledAt: i.scheduled_at, inspector: i.inspector_user_name ?? i.inspector_name, contractorInspected: i.contractor_name, outcome: i.outcome, findings: i.findings, reportIssuedAt: i.report_issued_at })) };
    }),

    tool(fn("get_open_items", "Get the open items needing attention across RFIs, client approvals and material approval requests — anything unresolved with a status, owner and due date. Use for 'what needs my attention', 'what is blocking us', 'what is open or overdue', 'what is pending sign-off', or 'which materials are awaiting approval'."), async (ctx) => {
      const internal = ctx.caller.project.ownerId === ctx.caller.user.id ||
        !!(ctx.caller.project.organizationId && ctx.caller.orgRoles.has(ctx.caller.project.organizationId));
      const repo = agentRepository(ctx.db, undefined, !internal);
      const now = Date.now();
      const overdue = (d: unknown): boolean => Boolean(d) && new Date(d as string).getTime() < now;
      // Three registers behind three different permissions; the caller gets
      // only the ones their role opens, and is told which were withheld.
      const { allowed, withheld } = readableSections(ctx, OPEN_ITEM_SECTIONS);
      const may = (key: (typeof OPEN_ITEM_SECTIONS)[number]["key"]): boolean => allowed.includes(key);
      const needsApprovals = may("approvals") || may("materialApprovals");
      const [rfis, approvals] = await Promise.all([
        may("rfis") ? repo.rfisOpen(ctx.projectId) : Promise.resolve([]),
        needsApprovals ? repo.approvalsOpen(ctx.projectId) : Promise.resolve([]),
      ]);
      return {
        output: {
          rfis: rfis.map((r) => ({ title: r.title, status: r.status, priority: r.priority, dueDate: r.due_date, overdue: overdue(r.due_date) })),
          approvals: may("approvals") ? approvals.filter((a) => a.kind !== "material").map((a) => ({ title: a.title, category: a.category, status: a.status, submittedBy: a.submittedBy, dueDate: a.due_date, overdue: overdue(a.due_date) })) : [],
          materialApprovals: may("materialApprovals") ? approvals.filter((a) => a.kind === "material").map((a) => ({ title: a.title, material: a.materialName, quantity: a.materialQuantity, unit: a.materialUnit, supplier: a.materialSupplier, neededBy: a.materialNeededBy, status: a.status, submittedBy: a.submittedBy, dueDate: a.due_date, overdue: overdue(a.due_date) })) : [],
          notPermitted: withheld,
        },
      };
    }),

    tool(fn("get_change_requests", "Get the project's change requests with their cost and schedule impact and decision status. A change request is the record of a design or scope change to a specific piece of work, so use this for questions about changes, variations, scope changes, what was varied on a named element, or why the budget or timeline is moving."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const changes = await repo.changeRequests(ctx.projectId);
      return {
        output: changes.map((c) => ({
          title: c.title,
          status: c.status,
          costImpact: c.cost_impact === null ? null : Number(c.cost_impact),
          scheduleImpactDays: c.time_impact_days === null ? null : Number(c.time_impact_days),
          currency: c.currency,
          reason: c.reason,
          decidedAt: c.decided_at,
          submittedBy: c.submittedBy,
        })),
      };
    }),

    tool(fn("get_selections", "Get the homeowner's finish/fixture selections (tile, taps, lighting…) with their allowance budget, deadline, decision status, the chosen option and its price, and any overage above the allowance. Use for questions about client selections, allowances, what the homeowner has chosen or still needs to choose, and selection overages."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const now = Date.now();
      const selections = (await repo.selections(ctx.projectId)) as Array<{
        id: string;
        title: string;
        category: string | null;
        status: string;
        allowance_amount: string | null;
        currency: string;
        due_date: string | null;
        decided_at: string | null;
        change_request_id: string | null;
        chosen_option_name: string | null;
        chosen_option_price: string | null;
      }>;
      return {
        output: selections.map((s) => {
          const allowance = s.allowance_amount === null ? null : Number(s.allowance_amount);
          const chosenPrice = s.chosen_option_price === null ? null : Number(s.chosen_option_price);
          const overage =
            allowance !== null && chosenPrice !== null
              ? Math.max(0, round2(chosenPrice - allowance))
              : null;
          return {
            title: s.title,
            category: s.category,
            status: s.status,
            allowance,
            currency: s.currency,
            chosenOption: s.chosen_option_name,
            chosenPrice,
            overage,
            dueDate: s.due_date,
            isOverdue:
              Boolean(s.due_date) &&
              new Date(String(s.due_date)).getTime() < now &&
              s.status === "open",
            decidedAt: s.decided_at,
            hasChangeRequest: s.change_request_id !== null,
          };
        }),
      };
    }),

    tool(fn("get_permits", "Get the project's permits with authority, status and key dates. Use for questions about permits, approvals to start work, regulatory status, or what is expiring."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const now = Date.now();
      const permits = await repo.permits(ctx.projectId);
      return {
        output: permits.map((p) => ({
          title: p.title,
          authority: p.authority,
          reference: p.reference_no,
          status: p.status,
          appliedDate: p.applied_date,
          approvedDate: p.approved_date,
          expiryDate: p.expiry_date,
          daysToExpiry: p.expiry_date ? Math.round((new Date(p.expiry_date as string).getTime() - now) / 86_400_000) : null,
        })),
      };
    }),

    tool(fn("create_rfi", "Draft an RFI (request for information) on the project, created in Draft status and attributed to the user, so they can review, assign and send it from the RFIs page. ONLY call this when the user explicitly asks to create/raise an RFI, and confirm the subject and question with them first — never invent content. Returns the created RFI's id and number.", {
      subject: { type: "string", description: "Short RFI subject (required)" },
      question: { type: "string", description: "The full question being asked (required)" },
    }, ["subject", "question"]), async (ctx, args) => {
      // rfis:create is enforced by toolsForCaller (see tool-permissions.ts).
      const service = rfisService(rfisRepository(ctx.db), {
        notifications: notificationsService(notificationsRepository(ctx.db), ctx.queue),
      });
      const isClient = ctx.caller.projectRoles.get(ctx.projectId) === "client";
      // No ballInCourtId => the RFI starts in Draft (the earliest status).
      const rfi = await service.create(
        ctx.projectId,
        {
          subject: requiredString(args.subject, 200, "subject"),
          question: requiredString(args.question, 8000, "question"),
        },
        { id: ctx.caller.user.id, name: ctx.caller.user.name },
        isClient ? "shared" : "internal",
      );
      return {
        output: {
          created: true,
          id: rfi.id,
          number: rfi.number,
          subject: rfi.subject,
          status: rfi.status,
          page: `/project/${ctx.projectId}/rfis`,
        },
      };
    }),
  ];
}
