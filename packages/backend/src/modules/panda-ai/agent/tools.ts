import type { Knex } from "knex";
import { openStoredFile, streamToBuffer } from "../../../lib/file-storage.ts";
import { extractDocumentText } from "../../../lib/document-text.ts";
import { renderPdfPagesToPng, pngToDataUrl } from "../../../lib/document-render.ts";
import { chatVision } from "../../../lib/llm-vision.ts";
import type { ProjectSectionPermissions } from "../../../lib/authorization.ts";
import type { PermissionMap } from "../../../lib/permissions.ts";
import type { QueueManager } from "../../../lib/queue/index.ts";
import { tasksRepository } from "../../tasks/repository.ts";
import { tasksService } from "../../tasks/service.ts";
import { rfisRepository } from "../../rfis/repository.ts";
import { rfisService } from "../../rfis/service.ts";
import { notificationsRepository } from "../../notifications/repository.ts";
import { notificationsService } from "../../notifications/service.ts";
import { financesRepository } from "../../finances/repository.ts";
import { stageCostsService } from "../../finances/stage-costs.ts";
import { purchaseOrdersRepository } from "../../purchase-orders/repository.ts";
import { transactionsRepository } from "../../transactions/repository.ts";
import { financeTools } from "./finance-tools.ts";
import { rfiTools } from "./rfi-tools.ts";
import { timelineShiftStatus } from "../../reporting/programme-figures.ts";
import { GET_PRECON_BOQ_DESCRIPTION, preconBoqLines } from "./precon-boq.ts";
import { preconWorkbookNotes } from "./precon-workbook.ts";
import { takeoffDocumentsTool } from "./takeoff-documents-tool.ts";
import { agentRepository } from "./repository.ts";
import { workRecordsRepository } from "./work-records.ts";
import { fn, round2, tool, type AgentTool } from "./tool-helpers.ts";
import { canRead, readableSections } from "./tool-permissions.ts";
import { diaryDates, shapeDiary } from "./diary.ts";
import { shapeLedger } from "./material-ledger.ts";

export interface ToolResult {
  output: unknown;
  navigate?: string;
}

/**
 * The calling user's identity and authorization inputs, captured from the
 * request that started the chat turn (same data the auth plugin loads).
 * Write tools re-run the exact assertions the domain routes run, so the
 * agent can never do more than the user could do themselves.
 */
export interface AgentCaller {
  user: { id: string; name: string };
  project: { id: string; ownerId: string | null; organizationId: string | null };
  orgRoles: ReadonlyMap<string, string>;
  projectRoles: ReadonlyMap<string, string>;
  orgPermissions: ReadonlyMap<string, PermissionMap>;
  projectSectionPermissions: ReadonlyMap<string, ProjectSectionPermissions>;
  projectGrants: ReadonlyMap<string, Record<string, readonly string[]>>;
}

export interface ToolContext {
  db: Knex;
  projectId: string;
  caller: AgentCaller;
  queue?: QueueManager;
}

/**
 * The domains find_work_records sweeps, each with the permission its own route
 * enforces. A caller who may not read RFIs must not get RFIs back just because
 * they asked about "culvert 1".
 */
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

const NAV_TARGETS: Record<string, string> = {
  overview: "overview",
  updates: "updates",
  materials: "materials",
  equipment: "equipment-requests",
  schedule: "project-chart",
  gantt: "project-chart",
  "project-chart": "project-chart",
  activities: "activities",
  "site-activity": "activities",
  "daily-log": "daily-log",
  "daily-logs": "daily-log",
  "look-aheads": "look-aheads",
  "look-ahead": "look-aheads",
  "key-dates": "key-dates",
  milestones: "milestones",
  stages: "stages",
  inspections: "inspections",
  approvals: "approvals",
  "change-requests": "change-requests",
  permits: "permits",
  finances: "finances",
  budget: "finances/budget",
  invoices: "finances/invoices",
  "milestone-payments": "finances/payments",
  "purchase-orders": "finances/purchase-orders",
  "payment-claims": "finances/payment-claims",
  contract: "finances/contract",
  "schedule-of-values": "finances/contract",
  transactions: "finances/transactions",
  advance: "finances/advance",
  retention: "finances/retention",
  "measured-work": "finances/measured-work",
  "final-account": "finances/final-account",
  tasks: "tasks",
  rfis: "rfis",
  documents: "documents",
  team: "team",
  settings: "settings",
};

const MAX_DOC_TEXT_CHARS = 16000;

function optionalString(value: unknown, maxLength: number): string | null {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  return s ? s.slice(0, maxLength) : null;
}

function requiredString(value: unknown, maxLength: number, field: string): string {
  const s = optionalString(value, maxLength);
  if (!s) throw new Error(`${field} is required`);
  return s;
}

export function buildTools(): AgentTool[] {
  return [
    tool(fn("find_work_records", "Find every record on the project whose text names a particular piece of work — a structure, a location, a chainage or an element such as 'culvert 1', 'ch 0+420', 'the retaining wall', 'kerbing'. It sweeps the records that DESCRIBE WORK in one call: activities, the delays logged against them, RFIs, change requests, risks, inspections and material orders, returning each match with its status, dates and notes. ALWAYS use this FIRST for 'what changed on X', 'what is the story on X', 'what happened with X', 'is there anything open on X', or any question that names a piece of work rather than a whole domain. Drawing markups are NOT where the history of a piece of work lives — do not answer these questions from get_drawing_markups. If this returns nothing, try a shorter or differently spelled term before telling the user there is no information.", {
      term: { type: "string", description: "The thing the user named, e.g. 'culvert 1', 'ch 0+420', 'asphalt', 'retaining wall'." },
    }, ["term"]), async (ctx, args) => {
      const repo = workRecordsRepository(ctx.db);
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

    tool(fn("get_schedule","Get the project schedule: phases and activities with dates, % complete, milestones and dependency counts. Activities are named after the work they cover ('Excavate & blind culvert 1 ch 0+420'), so this is where a named piece of work appears on the programme. Use for any question about the timeline, Gantt, what is on schedule, or what is late."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const [phases, activities] = await Promise.all([repo.phases(ctx.projectId), repo.activities(ctx.projectId)]);
      const now = Date.now();
      return {
        output: {
          phases: phases.map((p) => ({ id: p.id, name: p.name, status: p.status })),
          activities: activities.map((a) => {
            const preds = a.predecessors;
            const depCount = Array.isArray(preds) ? preds.length : typeof preds === "string" ? safeLen(preds) : 0;
            const end = a.planned_end_at ? new Date(String(a.planned_end_at)).getTime() : null;
            return {
              name: a.name,
              status: a.status,
              start: a.planned_start_at,
              end: a.planned_end_at,
              percentComplete: Number(a.percent_complete ?? 0),
              isMilestone: Boolean(a.is_milestone),
              dependencyCount: depCount,
              overdue: end !== null && end < now && a.status !== "Completed",
            };
          }),
        },
      };
    }),

    tool(fn("get_buildings", "Get the buildings (blocks/structures) in this project with their status and progress. A project may contain several buildings that share one funding pool but each have their own programme of work. Use for questions like 'how is Block B tracking' or 'which building is furthest along'."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const buildings = await repo.buildings(ctx.projectId);
      return {
        output: {
          buildings: buildings.map((b) => ({
            id: b.id,
            name: b.name,
            code: b.code,
            status: b.status,
            progressPercent: Number(b.progress_percent ?? 0),
          })),
        },
      };
    }),

    tool(fn("get_delays", "Get all logged delays for the project with their cost impact and resolution status, each tied to the activity it stopped. Use for questions about delays, lost time, or schedule slippage — and to find out what has held up a particular piece of work."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const delays = await repo.delays(ctx.projectId);
      return {
        output: delays.map((d) => ({
          activity: d.activityName,
          reason: d.reason_code,
          costImpact: Number(d.cost_impact ?? 0),
          startedAt: d.started_at,
          resolved: d.resolved_at !== null,
          notes: d.description,
        })),
      };
    }),

    tool(fn("get_schedule_position", "Get the project's contractual schedule position: the contract completion date, the revised completion date after awarded extensions of time, EOT days approved and still pending (time claims are change requests of type eot_only), how far the projected finish has shifted from the baseline programme, and every delay with its days lost, culpability (contractor / client / neutral) and whether it is claimable as an EOT. Use for 'are we late', 'when do we finish now', 'what is our EOT position', 'what are liquidated damages exposure', 'who is at fault for the delays', or any question about completion, time risk or extensions of time. Liquidated-damages exposure is only reported once the contract carries an LD rate."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const [dates, delays, claims, shift] = await Promise.all([
        repo.scheduleDates(ctx.projectId),
        repo.delaysWithCulpability(ctx.projectId),
        repo.eotClaims(ctx.projectId),
        repo.timelineShift(ctx.projectId),
      ]);
      let eotDaysApproved = 0;
      let eotDaysPending = 0;
      for (const claim of claims) {
        if (claim.status === "Approved" || claim.status === "Executed") {
          eotDaysApproved += Number(claim.days_awarded ?? 0);
        } else if (claim.status === "Submitted") {
          eotDaysPending += Number(claim.time_impact_days ?? 0);
        }
      }
      const openDelays = delays.filter((d) => d.resolved_at === null);
      return {
        output: {
          startDate: dates?.start_date ?? null,
          completionDate: dates?.completion_date ?? null,
          revisedCompletionDate: dates?.revised_completion_date ?? dates?.completion_date ?? null,
          eotDaysApproved,
          eotDaysPending,
          // Needs the contract's LD rate and cap to be meaningful; never guessed.
          ldExposure: null,
          // The programme page's "Timeline shift" and "Projected end" cards read the same fields.
          timelineShiftDays: Math.round(Number(shift?.shift ?? 0)),
          timelineShiftStatus: timelineShiftStatus(Math.round(Number(shift?.shift ?? 0))),
          projectedEndDate: dates?.revised_completion_date ?? dates?.completion_date ?? null,
          openDelayCount: openDelays.length,
          daysLostOpen: openDelays.reduce((sum, d) => sum + Number(d.days_lost ?? 0), 0),
          claims: claims.map((c) => ({
            title: c.title,
            status: c.status,
            daysClaimed: Number(c.time_impact_days ?? 0),
            daysAwarded: c.days_awarded === null ? null : Number(c.days_awarded),
            decidedAt: c.decided_at,
          })),
          delays: delays.map((d) => ({
            activity: d.activityName,
            reason: d.reason_code,
            daysLost: Number(d.days_lost ?? 0),
            culpability: d.culpability,
            eotClaimable: Boolean(d.eot_claimable),
            startedAt: d.started_at,
            endedAt: d.ended_at,
            resolved: d.resolved_at !== null,
          })),
        },
      };
    }),

    tool(fn("get_risks", "Get the project risk register (risk factors by severity, status and mitigation). Risks are usually written against a specific location or structure, so use this for questions about risks, what could go wrong, and what is threatening a named piece of work."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const risks = await repo.risks(ctx.projectId);
      return { output: risks.map((r) => ({ title: r.title, description: r.description, severity: r.severity })) };
    }),

    tool(fn("get_finances", "Get the project budget, spend, escrow, milestone payments and cost-to-stage (what each build stage has cost: committed = issued purchase orders, actual = logged expenses). Use for questions about money, budget, cashflow, payments, or what a stage has cost."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      // Cost-to-stage is the contractor's own position — GET
      // /projects/:id/finances/stage-costs takes finances:viewCosts, not the
      // plain finances:view that opens the rest of this tool.
      const maySeeCosts = canRead(ctx, "finances", "viewCosts");
      const [fin, milestones, stageCosts, stages] = await Promise.all([
        repo.finances(ctx.projectId),
        repo.milestonePayments(ctx.projectId),
        maySeeCosts
          ? stageCostsService({
              finances: financesRepository(ctx.db),
              transactions: transactionsRepository(ctx.db),
              purchaseOrders: purchaseOrdersRepository(ctx.db),
            }).byProject(ctx.projectId).catch(() => ({ stages: [] }))
          : Promise.resolve({ stages: [] }),
        maySeeCosts ? repo.stageNames(ctx.projectId) : Promise.resolve([]),
      ]);
      const stageName = new Map(stages.map((s) => [s.id, s.name]));
      return {
        output: {
          finances: fin ?? null,
          milestonePayments: milestones.map((m) => ({
            name: m.name,
            status: m.status,
            percentComplete: Number(m.percent_complete ?? 0),
            amount: Number(m.amount ?? 0),
            verified: Boolean(m.proof_verified),
          })),
          costToStage: stageCosts.stages.map((c) => ({
            stage: stageName.get(c.stageId) ?? c.stageId,
            committed: c.committed,
            actual: c.actual,
            currency: c.currency,
          })),
          notPermitted: maySeeCosts ? [] : ["costToStage"],
        },
      };
    }),

    tool(fn("get_schedule_of_values", "Get the project's Schedule of Values: for each Build Stage, its scheduled contract value and the monthly billing lines — the period, the percentage of the stage value billed that period, the amount, and whether it has been billed yet. Use for questions about a stage's billing schedule, how a stage's value is spread across months, what is scheduled to be billed when, or how much of a stage is still unscheduled. BuildPanda only LOGS these figures; it does not move money.", { stage: { type: "string", description: "Optional stage name (or part of it) to filter to one build stage." } }), async (ctx, args) => {
      const repo = agentRepository(ctx.db);
      const rows = (await repo.scheduleOfValues(ctx.projectId)) as Array<{
        stage_name: string | null;
        stage_value: string | null;
        period: string;
        percent: string;
        amount: string;
        billed: boolean;
      }>;
      const stageFilter = optionalString(args.stage, 200)?.toLowerCase() ?? null;
      const byStage = new Map<
        string,
        {
          stage: string;
          scheduledValue: number;
          lines: Array<{ period: string; percent: number; amount: number; billed: boolean }>;
        }
      >();
      for (const r of rows) {
        const name = r.stage_name ?? "—";
        if (stageFilter && !name.toLowerCase().includes(stageFilter)) continue;
        let entry = byStage.get(name);
        if (!entry) {
          entry = { stage: name, scheduledValue: round2(Number(r.stage_value ?? 0)), lines: [] };
          byStage.set(name, entry);
        }
        entry.lines.push({
          period: r.period,
          percent: Number(r.percent),
          amount: round2(Number(r.amount)),
          billed: r.billed,
        });
      }
      return {
        output: {
          stages: [...byStage.values()].map((s) => {
            const scheduledToDate = round2(s.lines.reduce((sum, l) => sum + l.amount, 0));
            const billedToDate = round2(
              s.lines.reduce((sum, l) => (l.billed ? sum + l.amount : sum), 0),
            );
            return {
              stage: s.stage,
              scheduledValue: s.scheduledValue,
              scheduledToDate,
              billedToDate,
              unscheduled: round2(s.scheduledValue - scheduledToDate),
              lines: s.lines,
            };
          }),
        },
        navigate: "contract",
      };
    }),

    tool(fn("get_finance_events", "Get the funding trail — a chronological log of who did what on this project's finances (funded the project, released a milestone from escrow, created/updated/removed a milestone, raised a dispute), with the actor and when. Use for questions about finance activity, history, or who recorded a funding action. Note: BuildPanda only LOGS these actions; it does not move money."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const rows = (await repo.financeEvents(ctx.projectId)) as {
        type: string;
        actor_name: string;
        summary: string;
        amount: string | null;
        created_at: string;
      }[];
      return {
        output: rows.map((r) => ({
          action: r.summary,
          by: r.actor_name,
          amount: r.amount === null ? null : Number(r.amount),
          at: r.created_at,
        })),
      };
    }),

    tool(fn("list_transactions", "List the project's logged expenditures (materials, labour, equipment, subcontractor, transport, permits_fees, utilities, professional_services, preliminaries, overhead, miscellaneous or any custom category the org added). Each entry is a real-world expense the team recorded — with title, description, category, amount, vendor, date transacted and reference. Also returns a rollup of totals per category and an overall total. Use for questions like 'how much did we spend on X', 'top spending categories', 'recent expenses', 'what did we spend this month'. Note: BuildPanda LOGS spend; it does not move money.", {
      category: { type: "string", description: "Optional exact category key or custom label to filter by (e.g. 'materials', 'labour', 'Scaffolding')." },
      from: { type: "string", description: "Optional ISO date (YYYY-MM-DD) inclusive lower bound on transacted_at." },
      to: { type: "string", description: "Optional ISO date (YYYY-MM-DD) inclusive upper bound on transacted_at." },
      limit: { type: "integer", minimum: 1, maximum: 500, description: "Optional cap on returned entries (default 200)." },
    }), async (ctx, args) => {
      const repo = agentRepository(ctx.db);
      const category = optionalString(args.category, 200) ?? undefined;
      const from = optionalString(args.from, 30) ?? undefined;
      const to = optionalString(args.to, 30) ?? undefined;
      const limit = typeof args.limit === "number" ? Math.max(1, Math.min(500, Math.trunc(args.limit))) : undefined;

      const [rows, totals] = await Promise.all([
        repo.transactions(ctx.projectId, { category, from, to, limit }),
        repo.transactionTotalsByCategory(ctx.projectId, { from, to }),
      ]);

      const typedRows = rows as Array<{
        id: string;
        title: string;
        description: string | null;
        category: string;
        category_type: string;
        amount: string;
        transacted_at: string;
        vendor: string | null;
        reference: string | null;
        created_at: string;
      }>;
      const typedTotals = totals as Array<{ category: string; total: string; count: string }>;

      const overallTotal = typedTotals.reduce((sum, t) => sum + Number(t.total), 0);

      return {
        output: {
          transactions: typedRows.map((r) => ({
            id: r.id,
            title: r.title,
            description: r.description,
            category: r.category,
            categoryType: r.category_type,
            amount: round2(Number(r.amount)),
            transactedAt: r.transacted_at,
            vendor: r.vendor,
            reference: r.reference,
          })),
          totalsByCategory: typedTotals.map((t) => ({
            category: t.category,
            total: round2(Number(t.total)),
            count: Number(t.count),
          })),
          overallTotal: round2(overallTotal),
          count: typedRows.length,
        },
        navigate: "transactions",
      };
    }),

    tool(fn("get_budget", "Get the project's budget categories with allocated (planned), committed and actual/spent amounts plus variance and remaining per category, and overall totals. Use for questions about budget lines, cost codes, where money is over/under budget. get_finances is only the high-level summary."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const rows = await repo.budgetCategories(ctx.projectId);
      const categories = rows.map((c) => {
        const allocated = Number(c.planned ?? 0);
        const committed = Number(c.committed ?? 0);
        const spent = Number(c.actual ?? 0);
        return {
          name: c.name,
          costCode: c.cost_code,
          allocated,
          committed,
          spent,
          variance: round2(allocated - spent),
          remaining: round2(allocated - committed - spent),
          overBudget: spent > allocated,
        };
      });
      const sum = (pick: (c: (typeof categories)[number]) => number): number =>
        round2(categories.reduce((total, c) => total + pick(c), 0));
      return {
        output: {
          categories,
          totals: {
            allocated: sum((c) => c.allocated),
            committed: sum((c) => c.committed),
            spent: sum((c) => c.spent),
            variance: sum((c) => c.variance),
          },
        },
      };
    }),

    tool(fn("get_purchase_orders", "Get the project's purchase orders with vendor, status, committed total and expected delivery date. Use for questions about POs, what has been ordered from vendors, committed procurement spend, or expected deliveries."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const orders = await repo.purchaseOrders(ctx.projectId);
      return {
        output: orders.map((po) => ({
          id: po.id,
          poNumber: po.po_number,
          vendor: po.vendor_name,
          status: po.status,
          total: round2(Number(po.total ?? 0)),
          orderDate: po.order_date,
          expectedDelivery: po.expected_date,
        })),
      };
    }),

    tool(fn("get_payment_claims", "Get the project's payment claims (progress claims): claim number, workflow status (Draft/Submitted/Approved/Rejected/Paid), claimed and approved amounts, claim period and linked milestone. Use for questions about progress claims, what has been claimed or approved for payment."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const claims = await repo.paymentClaims(ctx.projectId);
      return {
        output: claims.map((c) => {
          const amount = Number(c.amount ?? 0);
          const approved = c.status === "Approved" || c.status === "Paid";
          return {
            id: c.id,
            claimNumber: c.claim_number,
            status: c.status,
            claimedAmount: amount,
            approvedAmount: approved ? amount : null,
            periodStart: c.period_start,
            periodEnd: c.period_end,
            submittedAt: c.submitted_at,
            approvedAt: c.approved_at,
            milestone: c.milestone_name ?? null,
          };
        }),
      };
    }),

    tool(fn("get_transaction_summary", "Get the project's transaction ledger summary: total spending, a breakdown of spending by category (how much was spent on materials, labor, equipment, etc.), and the most recent transactions. Use for questions about where money is being spent, what categories have the highest costs, or recent expense records. BuildPanda only LOGS these figures; it does not move money."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const [analytics, recent, total] = await Promise.all([
        repo.transactionCategoryAnalytics(ctx.projectId),
        repo.transactionRecent(ctx.projectId, 15),
        repo.transactionTotal(ctx.projectId),
      ]);
      return {
        output: {
          totalSpent: total,
          categoryBreakdown: analytics.map((a) => ({
            category: a.category_name,
            total: Number(a.total),
            percentage: total > 0 ? Math.round((Number(a.total) / total) * 10000) / 100 : 0,
            transactionCount: Number(a.count),
          })),
          recentTransactions: recent.map((t) => ({
            id: t.id,
            title: t.title,
            amount: Number(t.amount),
            category: t.category_name,
            date: t.transaction_date,
          })),
        },
      };
    }),

    tool(fn("get_retention", "Get the project's retention position: the retention rate, amount currently held, and the staged releases — Stage 1 (Practical Completion) and Stage 2 (Defects Liability) — with their status. Use for questions about retention, money withheld from payments, or when retention is released. BuildPanda only LOGS these figures; it does not move money."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const [settings, releases] = await Promise.all([
        repo.paymentSettings(ctx.projectId),
        repo.retentionReleases(ctx.projectId),
      ]);
      return {
        output: {
          retentionRatePct: Number(settings?.retention_rate ?? 0),
          retentionHeld: Number(settings?.retention_held ?? 0),
          releasedPracticalCompletion: Number(settings?.retention_released_pc ?? 0),
          releasedDefectsLiability: Number(settings?.retention_released_dl ?? 0),
          releases: releases.map((r) => ({
            stage: Number(r.stage) === 1 ? "Practical Completion" : "Defects Liability",
            amount: Number(r.amount ?? 0),
            status: r.status,
            releasedAt: r.released_at,
            notes: r.notes,
          })),
        },
      };
    }),

    tool(fn("get_advance", "Get the project's mobilization advance position: the advance recorded, the amount still outstanding, the recovery (amortization) method, and each recovery logged against milestone certifications. Use for questions about the mobilization advance, upfront payment, or how much advance is left to recover. BuildPanda only LOGS these figures; it does not move money."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const [settings, amortizations] = await Promise.all([
        repo.paymentSettings(ctx.projectId),
        repo.advanceAmortizations(ctx.projectId),
      ]);
      const advance = Number(settings?.mobilization_advance ?? 0);
      const outstanding = Number(settings?.mobilization_outstanding ?? 0);
      return {
        output: {
          advanceRecorded: advance,
          outstanding,
          recovered: round2(advance - outstanding),
          recoveryMethod: settings?.mobilization_amort_type ?? null,
          recoveryValue: Number(settings?.mobilization_amort_value ?? 0),
          recoveries: amortizations.map((a) => ({
            amount: Number(a.amount ?? 0),
            recoveredAt: a.recovered_at,
            milestone: a.milestone_name ?? null,
          })),
        },
      };
    }),

    tool(fn("get_measured_work", "Get the project's measured work valuations (remeasurement/unit-rate records): description, quantity, unit rate, amount, valuation period and status (Draft/Certified/Invoiced), plus certified totals. Use for questions about measured work, unit-rate valuations, what has been certified, or remeasurement progress."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const records = await repo.measuredWork(ctx.projectId);
      const rows = records.map((r) => ({
        description: r.description,
        unit: r.unit,
        quantity: Number(r.quantity ?? 0),
        unitRate: Number(r.unit_rate ?? 0),
        amount: Number(r.amount ?? 0),
        periodStart: r.period_start,
        periodEnd: r.period_end,
        status: r.status,
        certifiedAt: r.certified_at,
      }));
      const totalFor = (status: string): number =>
        round2(rows.filter((r) => r.status === status).reduce((sum, r) => sum + r.amount, 0));
      return {
        output: {
          records: rows,
          totals: { draft: totalFor("Draft"), certified: totalFor("Certified"), invoiced: totalFor("Invoiced") },
        },
      };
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

    tool(fn("get_key_dates", "Get project key dates and milestones with their status (upcoming/met/missed)."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const dates = await repo.keyDates(ctx.projectId);
      return { output: dates.map((d) => ({ label: d.label, target: d.target_date, actual: d.actual_date, status: d.status })) };
    }),

    tool(fn("get_inspections", "Get project inspections: the independent inspection service BuildPanda carries out on the client's request. Returns the service status (Requested / Scheduled / Attended / Reported / Cancelled), the assigned BuildPanda inspector, the contractor being inspected, the pass/fail outcome and any findings."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const inspections = await repo.inspections(ctx.projectId);
      return { output: inspections.map((i) => ({ title: i.title, category: i.category, status: i.status, serviceStatus: i.service_status, riskLevel: i.risk_level, scheduledAt: i.scheduled_at, inspector: i.inspector_user_name ?? i.inspector_name, contractorInspected: i.contractor_name, outcome: i.outcome, findings: i.findings, reportIssuedAt: i.report_issued_at })) };
    }),

    tool(fn("get_materials", "Get planned material orders and requests (what was ordered) with status, supplier, cost and the deliveries received against each one (quantity, date, delivery-note number, and whether a load was rejected). This is the procurement list, NOT current stock on hand — for how much of a material is currently available, use get_material_stock. For which orders are running late, use get_late_material_orders."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const materials = await repo.materials(ctx.projectId);
      const deliveries = await repo.deliveriesForOrders(materials.map((m) => m.id));
      const byOrder = new Map<string, typeof deliveries>();
      for (const d of deliveries) {
        const bucket = byOrder.get(d.order_id);
        if (bucket) bucket.push(d);
        else byOrder.set(d.order_id, [d]);
      }
      return { output: materials.map((m) => ({
        material: m.material_name,
        quantity: m.quantity,
        unit: m.unit,
        supplier: m.supplier,
        status: m.status,
        neededBy: m.needed_by,
        estimatedCost: m.estimated_cost,
        deliveries: (byOrder.get(m.id) ?? []).map((d) => ({
          quantity: d.delivered_qty,
          deliveredAt: d.delivered_at,
          deliveryNote: d.delivery_note,
          rejected: d.rejected,
          rejectedReason: d.rejected_reason,
        })),
      })) };
    }),

    tool(fn("get_late_material_orders", "Get the material orders that are actually LATE right now: their needed-by date has passed and they have not been delivered, or the supplier's expected delivery date is after the date the material was needed. Cancelled and rejected orders are excluded. Use this for 'which material orders are late', 'what deliveries are overdue', or 'which suppliers do I need to chase' — do NOT infer lateness from get_materials yourself."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const today = new Date().toISOString().slice(0, 10);
      const orders = await repo.lateMaterials(ctx.projectId, today);
      return { output: {
        today,
        lateOrders: orders.map((m) => ({
          material: m.material_name,
          quantity: m.quantity,
          unit: m.unit,
          supplier: m.supplier,
          status: m.status,
          neededBy: m.needed_by,
          expectedDeliveryAt: m.expected_delivery_at,
          daysLate: m.needed_by < today
            ? Math.floor((Date.parse(today) - Date.parse(m.needed_by)) / 86400000)
            : 0,
          reason: m.needed_by < today ? "past its needed-by date" : "supplier promised it after it is needed",
          estimatedCost: m.estimated_cost,
        })),
      } };
    }),

    tool(fn("get_precon_boq", GET_PRECON_BOQ_DESCRIPTION), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const [lines, workbooks] = await Promise.all([
        preconBoqLines(repo, ctx.projectId),
        preconWorkbookNotes(repo, ctx.db, ctx.projectId),
      ]);
      return { output: { lines, ...workbooks } };
    }),

    takeoffDocumentsTool,

    tool(fn("get_boq_items", "Get Bill of Quantities (BoQ) line items from the accepted/converted proposal for this project, including description, group, quantity and unit. Use for BoQ quantity questions such as total doors, blocks, tiles, fixtures, or any 'how many/how much is in the BoQ' question. This is the planned BoQ, not procurement orders or live stock."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const items = await repo.boqItems(ctx.projectId);
      return {
        output: items.map((item) => ({
          proposalId: item.proposal_id,
          proposalTitle: item.proposal_title,
          proposalStatus: item.proposal_status,
          group: item.group_label,
          description: item.description,
          quantity: Number(item.qty ?? 0),
          unit: item.unit,
        })),
      };
    }),

    tool(fn("get_estimate", "Get the accepted estimate this project was converted from: revision, status, contract total, contingency and tax, every priced line (group, description, quantity, unit, rate, total) and the agreed payment stages (label and percent of contract). Use for 'what did we agree with the client', 'what was priced for X', 'what are the payment stages', or contract sum questions. Rates here are the client-facing agreed rates, not live spend."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const result = await repo.acceptedEstimate(ctx.projectId);
      if (!result) return { output: { estimate: null, note: "No estimate is linked to this project." } };
      const { estimate, items, schedule } = result;
      return {
        output: {
          proposalTitle: estimate.proposal_title,
          revision: `Rev ${estimate.revision_no}`,
          status: estimate.status,
          currency: estimate.currency,
          subtotal: Number(estimate.subtotal),
          contingencyPct: Number(estimate.contingency_pct),
          taxLabel: estimate.tax_label,
          taxPct: Number(estimate.tax_pct),
          taxAmount: Number(estimate.tax_amount),
          total: Number(estimate.total),
          acceptedAt: estimate.accepted_at,
          acceptedBy: estimate.accepted_by_name,
          items: items.map((i) => ({ group: i.group_label, description: i.description, quantity: Number(i.qty), unit: i.unit, rate: Number(i.unit_rate), total: Number(i.total) })),
          paymentStages: schedule.map((s) => ({ label: s.label, percent: Number(s.percent), amount: Math.round((Number(estimate.total) * Number(s.percent)) / 100), description: s.description })),
        },
      };
    }),

    tool(fn("get_programme_baseline", "Compare the programme baseline (the dates agreed at handoff from the accepted proposal) with the current planned and actual dates for every activity and milestone. Use for 'are we behind the baseline', 'which activities slipped', 'when was X supposed to finish versus now', or schedule variance questions. slipDays is positive when the current planned finish is later than the baseline finish."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const rows = await repo.programmeBaseline(ctx.projectId);
      const dayMs = 86_400_000;
      const slip = (baseline: string | Date | null, planned: string | Date | null) =>
        baseline && planned ? Math.round((new Date(planned).getTime() - new Date(baseline).getTime()) / dayMs) : null;
      return {
        output: rows.map((r) => ({
          activity: r.name,
          stage: r.stage,
          milestone: Boolean(r.is_milestone),
          status: r.status,
          percentComplete: Number(r.percent_complete),
          baselineStart: r.baseline_start_at,
          baselineFinish: r.baseline_end_at,
          plannedStart: r.planned_start_at,
          plannedFinish: r.planned_end_at,
          actualStart: r.actual_start_at,
          actualFinish: r.actual_end_at,
          slipDays: slip(r.baseline_end_at, r.planned_end_at),
          fromProposalProgramme: Boolean(r.programme_task_id),
        })),
      };
    }),

    tool(fn("get_material_stock", "Get the live on-hand stock for each material from the materials ledger, with the received and used totals behind it — the same figures the Material log page shows. Voided entries and entries still awaiting approval are EXCLUDED from received/used and from on-hand, so received minus used equals on hand; voidedReceived/voidedUsed report separately how much was logged and then voided. Use this for any question about how much of a material is currently available, in stock, remaining, received, or running low. For the individual movements, the voids and who voided them, use get_material_ledger."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const stock = await repo.materialStock(ctx.projectId);
      return {
        output: {
          materials: stock.map((s) => ({
            material: s.material_name,
            unit: s.unit,
            location: s.location_key,
            onHand: Number(s.on_hand_qty),
            totalReceived: Number(s.total_received ?? 0),
            totalUsed: Number(s.total_used ?? 0),
            voidedEntryCount: Number(s.voided_entry_count ?? 0),
            voidedReceived: Number(s.voided_received ?? 0),
            voidedUsed: Number(s.voided_used ?? 0),
            lowStockThreshold: s.low_stock_threshold === null ? null : Number(s.low_stock_threshold),
            lowStock: s.low_stock_threshold !== null && Number(s.on_hand_qty) <= Number(s.low_stock_threshold),
          })),
          // Only when there is stock to explain: an unconditional note would
          // make an empty result look like data to the grounding gate.
          ...(stock.length > 0
            ? {
                note: "totalReceived and totalUsed exclude voided and not-yet-approved entries, so onHand = totalReceived - totalUsed. A non-zero voidedEntryCount means movements were logged and then voided; say so and use get_material_ledger for the reason and who voided them.",
              }
            : {}),
        },
      };
    }),

    tool(fn("get_material_ledger", "Get the material log itself — every stock movement on the project newest first: receipts (IN), issues to site (USED) and VOIDS, each with its quantity, unit, location, supplier, delivery-note number, who logged it, its approval state and any flags. A VOIDED entry is still on the ledger: it comes back with voided=true, the void reason, who voided it and when, and countsTowardStock=false, and the VOID entry that reversed it appears as its own row. Use this for 'what was voided and why', 'who voided that delivery', 'what has been received or used recently', 'what is awaiting approval', or to explain a stock figure movement by movement. Never treat a voided entry as if it had not happened — report it as a void with its reason; never count it toward stock.", {
      limit: { type: "integer", minimum: 1, maximum: 200, description: "How many recent entries (default 50)." },
    }), async (ctx, args) => {
      const repo = agentRepository(ctx.db);
      const limit = typeof args.limit === "number"
        ? Math.max(1, Math.min(200, Math.trunc(args.limit)))
        : 50;
      const rows = await repo.materialLedgerEntries(ctx.projectId, limit);
      const voidedIds = rows.filter((r) => r.status === "Voided").map((r) => r.id);
      const reversals = await repo.materialLedgerReversalsFor(voidedIds);
      return { output: shapeLedger(rows, reversals) };
    }),

    tool(fn("get_suppliers", "Get the project's supplier directory (name, contact person, email, phone, address). Use for questions about who supplies materials, supplier contact details, or which vendors are on file."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const suppliers = await repo.suppliers(ctx.projectId);
      return {
        output: suppliers.map((s) => ({
          name: s.name,
          contactName: s.contact_name,
          email: s.email,
          phone: s.phone,
          address: s.address,
        })),
      };
    }),

    tool(fn("get_tasks", "Get the project's task board (Kanban) with each task's column, assignee and due date. Use for questions about tasks, the board, what's in progress, what's assigned to someone, or what tasks are overdue."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const now = Date.now();
      const tasks = await repo.tasks(ctx.projectId);
      return {
        output: tasks.map((t) => ({
          title: t.title,
          column: t.columnName,
          assignee: t.assigneeUserName ?? t.assigneeTeamName ?? null,
          dueDate: t.due_date,
          overdue: Boolean(t.due_date) && new Date(t.due_date as string).getTime() < now && t.columnName !== "Done",
        })),
      };
    }),

    tool(fn("get_task_links", "Get cross-references between tasks and other project records (RFIs, change requests, materials, invoices, milestone payments). Use when asked what a task is linked or related to, or what work connects to a specific RFI, change request, invoice or milestone."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const rows = await repo.taskEntityLinks(ctx.projectId);
      const byTask = new Map<string, { entityType: string; label: string }[]>();
      for (const row of rows as { taskTitle: string; entityType: string; label: string | null }[]) {
        const list = byTask.get(row.taskTitle) ?? [];
        list.push({ entityType: row.entityType, label: row.label ?? "(untitled)" });
        byTask.set(row.taskTitle, list);
      }
      return {
        output: [...byTask.entries()].map(([task, links]) => ({ task, linkedItems: links })),
      };
    }),

    tool(fn("get_task_comments", "Get the discussion/comments left on tasks — who said what and when. Use when asked about the conversation, notes, updates or discussion on a task, or what has been said about a specific piece of work."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const rows = (await repo.taskComments(ctx.projectId)) as {
        taskTitle: string;
        authorName: string;
        body: string;
        created_at: string;
      }[];
      const byTask = new Map<string, { author: string; body: string; at: string }[]>();
      for (const row of rows) {
        const list = byTask.get(row.taskTitle) ?? [];
        list.push({ author: row.authorName, body: row.body, at: row.created_at });
        byTask.set(row.taskTitle, list);
      }
      return {
        output: [...byTask.entries()].map(([task, comments]) => ({ task, comments })),
      };
    }),

    tool(fn("get_open_items", "Get the open items needing attention across RFIs, approvals (client sign-offs, with who they are waiting on and for how long) and material approval requests — anything unresolved with a status, owner and due date. Use for 'what needs my attention', 'what is blocking us', 'what is open or overdue', 'what is pending sign-off', or 'which materials are awaiting approval'."), async (ctx) => {
      const repo = agentRepository(ctx.db);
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
          approvals: may("approvals") ? approvals.filter((a) => a.kind !== "material").map((a) => ({ title: a.title, category: a.category, status: a.status, submittedBy: a.submittedBy, waitingOn: a.requestedReviewer ?? "anyone who can approve", waitingDays: Math.floor((now - new Date(a.created_at as string).getTime()) / 86_400_000), attachmentCount: Number(a.attachmentCount ?? 0), dueDate: a.due_date, overdue: overdue(a.due_date) })) : [],
          materialApprovals: may("materialApprovals") ? approvals.filter((a) => a.kind === "material").map((a) => ({ title: a.title, material: a.materialName, quantity: a.materialQuantity, unit: a.materialUnit, supplier: a.materialSupplier, neededBy: a.materialNeededBy, status: a.status, submittedBy: a.submittedBy, dueDate: a.due_date, overdue: overdue(a.due_date) })) : [],
          notPermitted: withheld,
        },
      };
    }),

    tool(fn("get_drawing_markups", "Get unresolved markup raised on the project's DRAWING SHEETS — redlines, revision clouds and pinned comments, with the sheet and revision they were raised against and whether that revision has since been superseded. Use ONLY when the question is about the drawings themselves: 'what is outstanding on the drawings', 'what did the architect flag', 'which comments are on a superseded revision', 'which RFIs came off a drawing'. This tool holds no activities, delays, RFIs, risks, inspections, changes or orders, so it is the WRONG tool for 'what changed on culvert 1' or any question naming a piece of work — use find_work_records for those. Most projects have no markup at all; an empty result here means nothing was redlined, never that the project has no information about the thing asked about."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const markups = await repo.drawingMarkupsOpen(ctx.projectId);
      return {
        output: {
          markups: markups.map((m) => ({
            sheet: m.sheet,
            revision: m.revision,
            onCurrentRevision: Boolean(m.on_current_revision),
            kind: m.kind,
            comment: m.comment,
            raisedBy: m.raisedBy,
            raisedOn: m.created_at,
            rfiRaised: Boolean(m.rfiId),
          })),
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

    tool(fn("list_documents", "List the documents and drawings on file for the project (name + category). Use this before analyzing a document so you know what exists."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const docs = await repo.documents(ctx.projectId);
      return { output: docs.map((d) => ({ id: d.id, fileName: d.file_name, category: d.categoryName, group: d.categoryGroup })) };
    }),

    tool(fn("analyze_document", "Read and extract the text of a specific document (PDF, Word, Excel, CSV). Use when the user asks about the contents of a document. Pass the documentId from list_documents.", { documentId: { type: "string", description: "The document id from list_documents" } }, ["documentId"]), async (ctx, args) => {
      const repo = agentRepository(ctx.db);
      const doc = await repo.documentFile(ctx.projectId, String(args.documentId));
      if (!doc) return { output: { error: "Document not found in this project." } };
      if (!doc.storage_path) return { output: { error: "This document has no file attached." } };
      try {
        const buffer = await streamToBuffer(await openStoredFile(doc.storage_path));
        const extracted = await extractDocumentText(buffer, doc.file_name);
        const text = extracted.text.slice(0, MAX_DOC_TEXT_CHARS);
        return {
          output: {
            fileName: doc.file_name,
            pageCount: extracted.pageCount,
            truncated: extracted.truncated || extracted.text.length > MAX_DOC_TEXT_CHARS,
            text,
          },
        };
      } catch (error) {
        return { output: { error: error instanceof Error ? error.message : "Could not read this document." } };
      }
    }),

    tool(fn("analyze_drawing", "Look at and describe an architectural/engineering drawing or a site photo (floor plan, elevation, section, structural, MEP, or an image). Use for drawings, plans, and photos where the visual content matters. Pass the documentId from list_documents.", { documentId: { type: "string", description: "The document id from list_documents" } }, ["documentId"]), async (ctx, args) => {
      const repo = agentRepository(ctx.db);
      const doc = await repo.documentFile(ctx.projectId, String(args.documentId));
      if (!doc) return { output: { error: "Document not found in this project." } };
      if (!doc.storage_path) return { output: { error: "This document has no file attached." } };
      const lower = doc.file_name.toLowerCase();
      const isImage = /\.(png|jpe?g|webp|gif)$/.test(lower);
      const isPdf = lower.endsWith(".pdf");
      if (!isPdf && !isImage) {
        return { output: { error: "Visual analysis supports PDF drawings and image files (.png, .jpg). Ask the user to export the drawing to PDF." } };
      }
      try {
        const buffer = await streamToBuffer(await openStoredFile(doc.storage_path));
        let images: string[];
        let pagesAnalyzed: number;
        if (isPdf) {
          const pngs = await renderPdfPagesToPng(buffer, { maxPages: 2, dpi: 150 });
          if (pngs.length === 0) return { output: { error: "Could not render this drawing." } };
          images = pngs.map((p) => pngToDataUrl(p));
          pagesAnalyzed = pngs.length;
        } else {
          const mime = doc.mime_type ?? "image/png";
          images = [`data:${mime};base64,${buffer.toString("base64")}`];
          pagesAnalyzed = 1;
        }
        const description = await chatVision(
          `This is "${doc.file_name}" from a construction project. If it is a drawing, describe the discipline, sheet title if visible, the spaces/rooms or systems depicted, major elements and callouts, and any revision or scale info you can read (note you cannot read fine dimensions reliably). If it is a photo, describe what is happening on site.`,
          images,
          { detail: "low" },
        );
        return { output: { fileName: doc.file_name, pagesAnalyzed, description: description ?? "No description produced." } };
      } catch (error) {
        return { output: { error: error instanceof Error ? error.message : "Could not analyze this drawing." } };
      }
    }),

    tool(fn("create_task", "Create a task on the project's task board (it goes to the first column, e.g. 'To Do'). ONLY call this when the user explicitly asks to create/add a task, and confirm the title and details with them first — never invent details they did not give. Returns the created task's id.", {
      title: { type: "string", description: "Short task title (required)" },
      description: { type: "string", description: "Optional longer description" },
      assigneeId: { type: "string", description: "Optional user id to assign — only if a user id is known; do not guess" },
      dueDate: { type: "string", description: "Optional due date, YYYY-MM-DD" },
    }, ["title"]), async (ctx, args) => {
      // tasks:add — the same check POST /projects/:id/tasks runs — is applied
      // by toolsForCaller before this body is reached (see tool-permissions.ts).
      const service = tasksService(tasksRepository(ctx.db), {
        notifications: notificationsService(notificationsRepository(ctx.db), ctx.queue),
      });
      const task = await service.createTask(
        ctx.projectId,
        {
          title: requiredString(args.title, 200, "title"),
          description: optionalString(args.description, 50000),
          assigneeId: optionalString(args.assigneeId, 100),
          dueDate: optionalString(args.dueDate, 40),
        },
        ctx.caller.user.id,
      );
      return {
        output: {
          created: true,
          id: task.id,
          title: task.title,
          assignee: task.assigneeName,
          dueDate: task.dueDate,
          page: `/project/${ctx.projectId}/tasks`,
        },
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

    ...financeTools(),
    ...rfiTools(),

    tool(fn("navigate", "Point the user to a page in the app. Returns a navigation target the UI shows as a button. Use when the user asks to go somewhere or you reference a page they should open.", { target: { type: "string", description: `One of: ${Object.keys(NAV_TARGETS).join(", ")}` } }, ["target"]), async (ctx, args) => {
      const key = String(args.target ?? "").toLowerCase();
      const slug = NAV_TARGETS[key];
      if (!slug) return { output: { error: `Unknown target. Valid: ${Object.keys(NAV_TARGETS).join(", ")}` } };
      const path = `/project/${ctx.projectId}/${slug}`;
      return { output: { navigatedTo: path }, navigate: path };
    }),
  ];
}

function safeLen(json: string): number {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}
