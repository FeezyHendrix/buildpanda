import { basisOf, manifestOf } from "../../proposals/basis.ts";
import { plansRepository } from "../../proposals/plans-repository.ts";
import { tenderRepository } from "../../proposals/tender-repository.ts";
import { GET_PRECON_BOQ_DESCRIPTION, preconBoqLines } from "./precon-boq.ts";
import { preconWorkbookNotes } from "./precon-workbook.ts";
import { agentRepository } from "./repository.ts";
import { fn, tool, type AgentTool } from "./tool-helpers.ts";

export function preconstructionTools(): AgentTool[] {
  return [
    tool(fn("get_precon_boq", GET_PRECON_BOQ_DESCRIPTION), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const [lines, workbooks] = await Promise.all([
        preconBoqLines(repo, ctx.projectId),
        preconWorkbookNotes(repo, ctx.db, ctx.projectId),
      ]);
      return { output: { lines, ...workbooks } };
    }),

    tool(fn("get_takeoff_documents", "Get the documents people asked Panda AI to make from this project's take-offs: a quantities schedule, a quote, an order list or another document. Each carries its title, what was asked for, its sections and every line (description, quantity, unit, rate, amount, drawing) as the figures stood at `figuresAsOf`. Use for 'what is in the cabinet schedule', 'what did we quote for the worktops', 'which documents exist for this take-off'. The figures are a copy taken at `figuresAsOf`; for the live measurements use get_precon_boq and say so when the two differ."), async (ctx) => {
      const rows = await agentRepository(ctx.db).takeoffDocuments(ctx.projectId, 20);
      return {
        output: rows.map((doc) => ({
          title: doc.title,
          takeoff: doc.takeoff_title,
          kind: doc.kind,
          askedFor: doc.request,
          openingNote: doc.intro,
          notes: doc.notes,
          figuresAsOf: new Date(doc.refreshed_at).toISOString(),
          sections: doc.sections.map((s) => ({
            heading: s.heading,
            lines: s.lines.map((l) => ({ description: l.description, quantity: l.qty, unit: l.unit, rate: l.rate, amount: l.amount, drawing: l.drawing })),
          })),
        })),
      };
    }),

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

    tool(fn("get_estimate", "Get the accepted estimate this project was converted from: revision, status, contract total, contingency and tax, every priced line (group, description, quantity, unit, rate, total) and the agreed payment stages (label and percent of contract). Also the tender record behind it: the bid decision, when the tender was due, and whether the document basis it was priced on was confirmed (and by whom, when, on how many documents). Use for 'what did we agree with the client', 'what was priced for X', 'what are the payment stages', 'was the drawing set confirmed', or contract sum questions. Rates here are the client-facing agreed rates, not live spend."), async (ctx) => {
      const repo = agentRepository(ctx.db);
      const result = await repo.acceptedEstimate(ctx.projectId);
      if (!result) return { output: { estimate: null, note: "No estimate is linked to this project." } };
      const { estimate, items, schedule } = result;
      const [plans, confirmed] = await Promise.all([
        plansRepository(ctx.db).listPlans(estimate.proposal_id),
        tenderRepository(ctx.db).latestBasisConfirmation(estimate.proposal_id),
      ]);
      const basis = basisOf(manifestOf(plans), confirmed);
      return {
        output: {
          bidDecision: estimate.bid_decision ?? null,
          tenderDueAt: estimate.due_at ? new Date(estimate.due_at).toISOString() : null,
          tenderDueTimezone: estimate.due_timezone ?? null,
          documentBasis: {
            state: basis.state,
            currentDocuments: basis.currentCount,
            confirmedAt: basis.confirmation?.confirmedAt ?? null,
            confirmedBy: basis.confirmation?.confirmedByName ?? null,
            confirmedDocuments: basis.confirmation?.documentCount ?? null,
            changedSinceConfirmed: basis.changes,
          },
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
  ];
}
