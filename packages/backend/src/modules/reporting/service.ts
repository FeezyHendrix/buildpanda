import { allowedReportReads } from "./snapshot-policy.ts";
import { reportingSnapshotRepository } from "./snapshot-repository.ts";
import { daysBetween, toNumber, round2, toCashFlowCurve, daysUntil } from "./snapshot-figures.ts";
import type { Knex } from "knex";
import { budgetRepository } from "../budget/repository.ts";
import { financesRepository } from "../finances/repository.ts";
import { stageBudgetLines } from "../finances/finance-summary.ts";
import { stageCostsService } from "../finances/stage-costs.ts";
import { purchaseOrdersRepository } from "../purchase-orders/repository.ts";
import { stagesRepository } from "../stages/repository.ts";
import { stagesService } from "../stages/service.ts";
import { transactionsRepository } from "../transactions/repository.ts";
import { invoicesRepository } from "../invoices/repository.ts";
import { invoicesService } from "../invoices/service.ts";
import { pandaAiRepository } from "../panda-ai/repository.ts";
import { toInsight } from "../panda-ai/types.ts";
import {
  cashFlowCurve,
  hasStageFigures,
  stageBudgetPoints,
  sumByPeriod,
} from "./finance-position.ts";
import type {
  ReportingReadOptions,
  BudgetCategoryPoint,
  HealthPoint,
  InvoiceAgingBuckets,
  PhaseRef,
  ProjectReportingSnapshot,
} from "./types.ts";

const RECENT_WINDOW_DAYS = 14;


import { programmeFigures, timelineShiftStatus } from "./programme-figures.ts";
import { localToday } from "../rfis/service.ts";

export function reportingService(db: Knex, options: ReportingReadOptions = {}) {
  const allowed = allowedReportReads(options.can ?? (() => true));
  const budgetRepo = budgetRepository(db);
  const invoiceRepo = invoicesRepository(db);
  const invoices = invoicesService(invoiceRepo);
  const pandaAi = pandaAiRepository(db);
  const stagesRepo = stagesRepository(db);
  // Only the priced billing-sheet months are wanted here, which is all this
  // narrow wiring of the stages service can answer.
  const stages = stagesService(stagesRepo, async () => undefined);
  const transactionsRepo = transactionsRepository(db, options.expenseReaderId);
  // The overview must answer with the same money the finance pages publish, so
  // it reads the stage cost model rather than the hand-kept budget sheet.
  const stageCosts = stageCostsService({
    finances: financesRepository(db),
    transactions: transactionsRepo,
    purchaseOrders: purchaseOrdersRepository(db),
  });

  async function buildSnapshot(
    projectId: string,
  ): Promise<ProjectReportingSnapshot> {
    const now = new Date();
    const generatedAt = now.toISOString();
    const today = generatedAt.slice(0, 10);
    const recentCutoff = new Date(
      now.getTime() - RECENT_WINDOW_DAYS * 86_400_000,
    ).toISOString();

    const [database, categories, periods, budgetDeltas, invoiceList, latestInsight, stageRows, stageCostRows, monthlyActual, sovLines] = await Promise.all([
      reportingSnapshotRepository(db).load(projectId, recentCutoff, allowed, options.taskReaderId),
allowed.has("categories") ? budgetRepo.listCategories(projectId) : Promise.resolve([]),
allowed.has("periods") ? budgetRepo.listPeriods(projectId) : Promise.resolve([]),
allowed.has("budgetDeltas") ? budgetRepo.allocationDeltas(projectId) : Promise.resolve([]),
allowed.has("invoiceList") ? invoices.listByProject(projectId, allowed.has("categories") ? undefined : "receivable") : Promise.resolve([]),
allowed.has("latestInsight") ? pandaAi.latestForProject(projectId) : Promise.resolve(undefined),
allowed.has("stageRows") ? stagesRepo.listByProject(projectId) : Promise.resolve([]),
allowed.has("stageCostRows") ? stageCosts.byProject(projectId) : Promise.resolve({ stages: [] }),
allowed.has("monthlyActual") ? transactionsRepo.sumByMonth(projectId) : Promise.resolve([]),
allowed.has("sovLines") ? stages.listScheduleOfValues(projectId).catch(() => []) : Promise.resolve([])
]);
    const { project, programmePhasing, milestoneAgg, escrowRow, changeApproved, changePending, phases, pendingApprovals, expiringPermits, overdueActivities, upcomingKeyDates, missedKeyDates, riskOpen, riskHigh, trendRows, inspections, recentUpdates, latestUpdate, recentDailyLogs, lateMaterialOrders, pendingMaterialApprovals, projectDates, eotPosition, delayedActivities, timelineShift, overdueRfis, overdueTasks, expiredPermits, expiringSoonPermits } = database;

    if (!project) {
      throw new Error(`Project ${projectId} not found`);
    }

    const deltaByCategory = new Map(
      budgetDeltas.map((d) => [d.budget_category_id, d]),
    );
    const sheetPoints: BudgetCategoryPoint[] = categories.map((c) => {
      const delta = deltaByCategory.get(c.id);
      const planned = round2(
        toNumber(c.planned) + (delta?.approved_change ?? 0),
      );
      const committed = round2(
        toNumber(c.committed) + (delta?.committed_change ?? 0),
      );
      const actual = options.expenseReaderId ? 0 : round2(toNumber(c.actual) + (delta?.paid_invoice ?? 0));
      return {
        id: c.id,
        name: c.name,
        costCode: c.cost_code,
        planned,
        committed,
        actual,
        variance: round2(planned - actual),
      };
    });

    // Cost is recorded against stages, so the stage lines are the real budget
    // position. The hand-kept budget sheet is only the fallback, for a project
    // that keeps its costs there and has no stage figures at all.
    const stagePoints = stageBudgetPoints(
      stageBudgetLines(
        stageRows.map((row) => ({
          stageId: row.id,
          name: row.name,
          scheduledValue: toNumber(row.value),
          expectedCost: toNumber(row.expected_cost ?? 0),
        })),
        new Map(
          stageCostRows.stages.map((c) => [
            c.stageId,
            { committed: c.committed, actual: c.actual },
          ]),
        ),
      ),
    );
    const categoryPoints = hasStageFigures(stagePoints) ? stagePoints : sheetPoints;

    /*
     * The S-curve: what the job is meant to bill each month against what it has
     * actually cost. Planned comes from the billing sheet the QS keeps (the
     * priced schedule of values), falling back to the programme's cost phasing
     * and then to the hand-entered cash-flow periods. Actual is the expense
     * ledger by month, on the same credit rules as the stage figures — both are
     * records of money moved off-platform, never movements made here.
     */
    const plannedMonths = sumByPeriod(
      sovLines.length > 0
        ? sovLines.map((line) => ({ period: line.period, amount: toNumber(line.periodAmount) }))
        : programmePhasing.length > 0
          ? programmePhasing.map((p) => ({ period: p.period, amount: toNumber(p.planned_cost) }))
          : periods.map((row) => ({ period: row.period, amount: toNumber(row.planned) })),
    );
    const actualMonths = sumByPeriod([
      ...monthlyActual.map((row) => ({ period: row.month, amount: toNumber(row.total) })),
      // A project that keeps its cash flow by hand still gets its actuals drawn.
      ...(monthlyActual.length === 0 && !options.expenseReaderId
        ? periods.map((row) => ({ period: row.period, amount: toNumber(row.actual) }))
        : []),
    ]);
    const cashFlow = cashFlowCurve(plannedMonths, actualMonths);

    const totalPlanned = round2(
      categoryPoints.reduce((sum, c) => sum + c.planned, 0),
    );
    const totalCommitted = round2(
      categoryPoints.reduce((sum, c) => sum + c.committed, 0),
    );
    const totalActual = round2(
      categoryPoints.reduce((sum, c) => sum + c.actual, 0),
    );

    const invoicedTotal = round2(
      invoiceList.reduce((sum, i) => sum + i.totalInvoiced, 0),
    );
    const paidTotal = round2(
      invoiceList.reduce((sum, i) => sum + i.amountPaid, 0),
    );
    const retentionHeld = round2(
      invoiceList.reduce((sum, i) => sum + i.retentionAmount, 0),
    );

    const aging: InvoiceAgingBuckets = {
      current: 0,
      thirtyToSixty: 0,
      sixtyToNinety: 0,
      overNinety: 0,
    };
    let overdueCount = 0;
    for (const invoice of invoiceList) {
      if (invoice.status === "Paid" || invoice.balanceDue <= 0) continue;
      const balance = invoice.balanceDue;
      if (!invoice.dueDate) {
        aging.current += balance;
        continue;
      }
      const overdueDays = -daysUntil(invoice.dueDate, today);
      if (overdueDays > 0) overdueCount += 1;
      if (overdueDays <= 30) aging.current += balance;
      else if (overdueDays <= 60) aging.thirtyToSixty += balance;
      else if (overdueDays <= 90) aging.sixtyToNinety += balance;
      else aging.overNinety += balance;
    }
    aging.current = round2(aging.current);
    aging.thirtyToSixty = round2(aging.thirtyToSixty);
    aging.sixtyToNinety = round2(aging.sixtyToNinety);
    aging.overNinety = round2(aging.overNinety);

    const milestoneCount = (status: string): number =>
      toNumber(milestoneAgg.find((m) => m.status === status)?.count);

    const phasesInProgress: PhaseRef[] = phases
      .filter((p) => p.status === "InProgress")
      .map((p) => ({
        id: p.id,
        name: p.name,
        progressPercent: toNumber(p.progress_percent),
      }));
    const phasesUpcoming: PhaseRef[] = phases
      .filter((p) => p.status === "Pending")
      .map((p) => ({
        id: p.id,
        name: p.name,
        progressPercent: toNumber(p.progress_percent),
      }));

    const inspectionCount = (status: string): number =>
      toNumber(inspections.find((i) => i.status === status)?.count);
    const inspectionTotal = inspections.reduce(
      (sum, i) => sum + toNumber(i.count),
      0,
    );

    const latestUpdateAt = (latestUpdate as { last: string | null } | undefined)
      ?.last;

    // Awarded days survive execution, so an executed claim still counts as time
    // won; only a claim still awaiting a decision counts as pending.
    const eotDays = { approved: 0, pending: 0 };
    for (const claim of eotPosition) {
      if (claim.status === "Approved" || claim.status === "Executed") {
        eotDays.approved += toNumber(claim.days_awarded);
      } else if (claim.status === "Submitted") {
        eotDays.pending += toNumber(claim.time_impact_days);
      }
    }

    const insight = latestInsight ? toInsight(latestInsight) : null;
    const trend: HealthPoint[] = trendRows
      .map((row) => ({
        at: new Date(
          (row as { created_at: Date | string }).created_at,
        ).toISOString(),
        score: toNumber((row as { health_score: number }).health_score),
      }))
      .reverse();

    return {
      projectId,
      generatedAt,
      currency: project.currency,
      projectName: project.name,
      status: project.status,
      finance: {
        budget: {
          totalPlanned,
          totalCommitted,
          totalActual,
          totalVariance: round2(totalPlanned - totalActual),
          totalRemaining: round2(totalPlanned - totalActual),
          categoryCount: categoryPoints.length,
          overBudgetCount: categoryPoints.filter((c) => c.actual > c.planned)
            .length,
          categories: categoryPoints,
        },
        cashFlow: { points: cashFlow },
        invoices: {
          count: invoiceList.length,
          invoicedTotal,
          paidTotal,
          outstanding: round2(Math.max(invoicedTotal - paidTotal, 0)),
          retentionHeld,
          overdueCount,
          aging,
        },
        milestones: {
          total: milestoneAgg.reduce((sum, m) => sum + toNumber(m.count), 0),
          completed: milestoneCount("Completed"),
          inProgress: milestoneCount("InProgress"),
          pending: milestoneCount("Pending"),
          lockedInEscrow: toNumber(escrowRow?.retention_held),
        },
        changeRequests: {
          approvedCostImpact: toNumber(changeApproved?.sum),
          pendingCostImpact: toNumber(changePending?.sum),
        },
      },
      schedule: {
        completionDate: projectDates?.completion_date ?? null,
        revisedCompletionDate: projectDates?.revised_completion_date ?? null,
        eotDaysApproved: eotDays.approved,
        eotDaysPending: eotDays.pending,
        // Needs the contract's LD rate and cap, which arrive with the contract
        // terms; a made-up figure here would be a claim, not a report.
        ldExposure: null,
        delayedActivities: {
          count: toNumber(delayedActivities?.activities),
          daysLost: toNumber(delayedActivities?.days),
        },
        timelineShiftDays: Math.round(toNumber(timelineShift?.shift)),
        timelineShiftStatus: timelineShiftStatus(Math.round(toNumber(timelineShift?.shift))),
        ...(allowed.has("projectDates") ? await programmeFigures(db, projectId, localToday(now), allowed.has("recentDailyLogs")) : { workItems: { total: 0, completed: 0, remaining: 0 }, dailyLogsToday: 0 }),
        progressPercent: toNumber(project.progress_percent),
        phasesInProgress,
        phasesUpcoming,
        programmeCostCurve:
          programmePhasing.length > 0
            ? toCashFlowCurve(
                programmePhasing.map((p) => ({
                  period: p.period,
                  planned: p.planned_cost,
                  actual: "0",
                })),
              )
            : null,
      },
      operations: {
        pendingApprovals: toNumber(pendingApprovals?.count),
        expiringPermits: toNumber(expiringPermits?.count),
        overdueActivities: toNumber(overdueActivities?.count),
        upcomingKeyDates: toNumber(upcomingKeyDates?.count),
        missedKeyDates: toNumber(missedKeyDates?.count),
        lateMaterialOrders: toNumber(lateMaterialOrders?.count),
        pendingMaterialApprovals: toNumber(pendingMaterialApprovals?.count),
        overdueRfis: toNumber(overdueRfis?.count),
        overdueTasks: toNumber(overdueTasks?.count),
        expiredPermits: toNumber(expiredPermits?.count),
        expiringSoonPermits: toNumber(expiringSoonPermits?.count),
      },
      health: {
        score: insight?.healthScore ?? null,
        suggestions: insight?.suggestions ?? [],
        lastAnalyzedAt: insight?.createdAt ?? null,
        trendOldestFirst: trend,
      },
      risks: {
        open: toNumber(riskOpen?.count),
        high: toNumber(riskHigh?.count),
      },
      inspections: {
        total: inspectionTotal,
        failed: inspectionCount("Action Required"),
        pending: inspectionCount("Scheduled"),
      },
      activity: {
        recentUpdateCount: toNumber(
          (recentUpdates as { count: string } | undefined)?.count,
        ),
        daysSinceLastUpdate: latestUpdateAt
          ? daysBetween(latestUpdateAt, now)
          : null,
        recentDailyLogCount: toNumber(
          (recentDailyLogs as { count: string } | undefined)?.count,
        ),
        phaseCount: phases.length,
        pendingPhaseCount: phases.filter((p) => p.status !== "Done").length,
      },
    };
  }

  return { buildSnapshot };
}

export type ReportingService = ReturnType<typeof reportingService>;
