import { agentRepository } from "./repository.ts";
import { fn, tool, type AgentTool } from "./tool-helpers.ts";

// its own file because tools.ts is far over the 400-line ceiling
export const takeoffDocumentsTool: AgentTool =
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
    });
