import type { Knex } from "knex";
import type {
  BidDecision,
  EstimateRow,
  ProposalListParams,
  ProposalRow,
  ProposalStatus,
  ProposalView,
  ProposalViewCounts,
} from "./types.ts";

// Which list a tender sits in. The SQL and `inView` state one rule each way:
// the database filters with the first, and the tests hold the second to it.
const VIEW_SQL: Record<ProposalView, string> = {
  undecided: "p.bid_decision IS NULL AND p.status NOT IN ('Accepted', 'Converted', 'Lost', 'Expired')",
  active: "p.bid_decision = 'pursue' AND p.status IN ('New', 'Preparing', 'Revising', 'UnderReview')",
  sent: "p.status = 'Sent'",
  won: "p.status IN ('Accepted', 'Converted')",
  closed: "(p.bid_decision IN ('hold', 'decline') OR p.status IN ('Lost', 'Expired'))",
};

const OPEN: ProposalStatus[] = ["New", "Preparing", "Revising", "UnderReview"];
const WON: ProposalStatus[] = ["Accepted", "Converted"];
const OVER: ProposalStatus[] = ["Lost", "Expired"];

export function inView(view: ProposalView, p: { status: ProposalStatus; bidDecision: BidDecision | null }): boolean {
  if (view === "undecided") return p.bidDecision === null && !WON.includes(p.status) && !OVER.includes(p.status);
  if (view === "active") return p.bidDecision === "pursue" && OPEN.includes(p.status);
  if (view === "sent") return p.status === "Sent";
  if (view === "won") return WON.includes(p.status);
  return p.bidDecision === "hold" || p.bidDecision === "decline" || OVER.includes(p.status);
}

const numberLabel = (number: number) => `BP-${String(number).padStart(4, "0")}`;
const iso = (value: Date | string | null): string | null => (value ? new Date(value).toISOString() : null);

export function proposalListRepository(db: Knex) {
  async function listByOrg(orgId: string, params: ProposalListParams) {
    // Typed search text is matched as written: % and _ are not wildcards here.
    const pattern = params.q?.trim() ? `%${params.q.trim().replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
    const scoped = () =>
      db<ProposalRow>("proposals as p")
        .where("p.org_id", orgId)
        .modify((q) => {
          if (pattern) q.whereRaw("(p.title ILIKE ? OR p.client_name ILIKE ? OR p.location ILIKE ?)", [pattern, pattern, pattern]);
        });

    const filtered = scoped().modify((q) => {
      if (params.status) q.where("p.status", params.status);
      if (params.view) q.whereRaw(VIEW_SQL[params.view]);
    });

    const [totalRow, countsRow, rows] = await Promise.all([
      filtered.clone().count<{ count: string }[]>("p.id as count").first(),
      // The counts ignore the chosen list and status, so each tab shows what it would hold.
      scoped()
        .select(
          db.raw("count(*) AS all"),
          ...(Object.keys(VIEW_SQL) as ProposalView[]).map((view) => db.raw(`count(*) FILTER (WHERE ${VIEW_SQL[view]}) AS ${view}`)),
        )
        .first(),
      filtered
        .clone()
        .leftJoin(
          db<EstimateRow>("estimates as e")
            .whereNotIn("e.status", ["Superseded"])
            .select("e.proposal_id", db.raw("MAX(e.revision_no) as latest_rev"), db.raw("MAX(e.total) as latest_total"))
            .groupBy("e.proposal_id")
            .as("est"),
          "est.proposal_id",
          "p.id",
        )
        .leftJoin("user as ow", "ow.id", "p.owner_id")
        .select(
          "p.id",
          "p.number",
          "p.title",
          "p.client_name",
          "p.location",
          "p.status",
          "p.currency",
          "p.valid_until",
          "p.created_at",
          "p.due_at",
          "p.due_timezone",
          "p.bid_decision",
          "p.owner_id",
          "ow.name as owner_name",
          db.raw("est.latest_total as estimate_total"),
        )
        // What is due soonest comes first; tenders with no due date follow, newest work first.
        .orderByRaw("p.due_at ASC NULLS LAST")
        .orderBy("p.updated_at", "desc")
        .limit(params.limit)
        .offset(params.offset),
    ]);

    const counts = (countsRow ?? {}) as unknown as Record<string, string | number | undefined>;
    const viewCounts: ProposalViewCounts = {
      all: Number(counts["all"] ?? 0),
      undecided: Number(counts["undecided"] ?? 0),
      active: Number(counts["active"] ?? 0),
      sent: Number(counts["sent"] ?? 0),
      won: Number(counts["won"] ?? 0),
      closed: Number(counts["closed"] ?? 0),
    };

    return {
      total: Number(totalRow?.count ?? 0),
      rows: (rows as unknown as Array<Record<string, unknown>>).map((r) => ({
        id: r["id"] as string,
        number: r["number"] as number,
        numberLabel: numberLabel(r["number"] as number),
        title: r["title"] as string,
        clientName: r["client_name"] as string,
        location: r["location"] as string | null,
        status: r["status"] as ProposalStatus,
        currency: r["currency"] as string,
        validUntil: (r["valid_until"] as string | null) ?? null,
        createdAt: r["created_at"] as string,
        estimateTotal: r["estimate_total"] != null ? Number(r["estimate_total"]) : null,
        dueAt: iso(r["due_at"] as Date | string | null),
        dueTimezone: (r["due_timezone"] as string | null) ?? null,
        bidDecision: (r["bid_decision"] as BidDecision | null) ?? null,
        ownerId: (r["owner_id"] as string | null) ?? null,
        ownerName: (r["owner_name"] as string | null) ?? null,
      })),
      viewCounts,
    };
  }

  return { listByOrg };
}
