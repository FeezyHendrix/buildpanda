import type { ReactNode } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/atoms/table";
import { TakeoffDocuments } from "@/components/molecules/measure/takeoff-documents";
import type { PreconSnapshot } from "@/api/precon";
import { displayMeasure, useMeasureProfile } from "@/lib/measure-profile";

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });

/**
 * What was measured and what it comes to, for someone who measures to order or
 * to quote. No allowances, no tax, nothing to configure.
 */
export function MeasuredTable({ snapshot }: { snapshot: PreconSnapshot }) {
  const { lengthUnit } = useMeasureProfile();
  const measured = snapshot.rows.filter((r) => (r.rowType === "item" || r.rowType === "provisional_sum") && r.status !== "rejected");
  const unpriced = measured.filter((r) => r.amount === null).length;
  return (
    <div>
      <h2 className="text-caption-l font-semibold text-ink">What you measured</h2>
      <p className="mt-0.5 text-caption-m text-ink-muted">Quantities times your rates. BuildPanda records these figures; no money moves here.</p>
      <div className="mt-3 overflow-hidden rounded-none border border-line">
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Item</TableHeaderCell>
              <TableHeaderCell align="right">Quantity</TableHeaderCell>
              <TableHeaderCell align="right">Rate</TableHeaderCell>
              <TableHeaderCell align="right">Amount</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {measured.map((row) => (
              <TableRow key={row.id}>
                <TableCell>{row.description}</TableCell>
                <TableCell align="right" className="tabular-nums">{displayMeasure(row.qty, row.unit, lengthUnit)}</TableCell>
                <TableCell align="right" className="tabular-nums">{row.rate !== null ? naira.format(row.rate) : <span className="text-ink-muted">No rate</span>}</TableCell>
                <TableCell align="right" className="font-medium tabular-nums">{row.amount !== null ? naira.format(row.amount) : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="flex items-baseline justify-between border-t border-line bg-grey-50 px-6 py-3">
          <p className="text-caption-m text-ink-muted">
            {measured.length} measurement{measured.length === 1 ? "" : "s"}
            {unpriced > 0 ? ` · ${unpriced} with no rate, left out of the total` : ""}
          </p>
          <p className="text-lg font-semibold tabular-nums text-ink">{naira.format(snapshot.summary.measuredTotal)}</p>
        </div>
      </div>
    </div>
  );
}
MeasuredTable.displayName = "MeasuredTable";

interface Props {
  /** The figures: the measured table, the bid summary or the areas total. */
  summary: ReactNode;
  takeoffId: string | null;
  measured: number;
  plain: boolean;
  files: ReactNode;
  filesNote: string | null;
  proposalTitle: string;
  proposalNote: string;
  proposal: ReactNode;
  footnote: string;
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="text-caption-l font-semibold text-ink">{title}</h2>
      {note ? <p className="mt-0.5 text-caption-m text-ink-muted">{note}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/**
 * The Results step for every kind of take-off: the figures on the left, and
 * what leaves the product on the right (documents, files, a proposal).
 */
export function ResultsLayout({ summary, takeoffId, measured, plain, files, filesNote, proposalTitle, proposalNote, proposal, footnote }: Props) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div>{summary}</div>
      <div className="space-y-8">
        {takeoffId ? (
          <Section title="Documents" note={plain ? "Ask in your own words. Panda writes it from these measurements." : "Ask Panda AI for a schedule, a priced summary or an order list. Every figure comes from the measured lines."}>
            <TakeoffDocuments takeoffId={takeoffId} measured={measured} plain={plain} />
          </Section>
        ) : null}
        <Section title="Files">
          <div className="flex flex-wrap gap-2">{files}</div>
          {filesNote ? <p className="mt-2 text-caption-m text-ink-muted">{filesNote}</p> : null}
          <p className="mt-2 text-caption-m text-ink-muted">For the drawing with the measurements on it, open Sheet on the Measure step and download the marked-up drawing.</p>
        </Section>
        <Section title={proposalTitle} note={proposalNote}>
          {proposal}
        </Section>
        <p className="border-t border-line-hair pt-3 text-caption-m text-ink-muted">{footnote}</p>
      </div>
    </div>
  );
}
ResultsLayout.displayName = "ResultsLayout";
