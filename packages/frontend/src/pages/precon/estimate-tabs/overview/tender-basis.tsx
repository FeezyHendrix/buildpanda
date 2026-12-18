import { useState, type ReactNode } from "react";
import { Button } from "@/components/atoms/button";
import type { Proposal } from "@/api/proposals";
import { useAbility } from "@/contexts/ability-context";
import { countries } from "@/lib/countries";
import { CONTRACT_BASIS_LABEL, dueState, UNITS_LABEL } from "@/lib/tender-meta";
import { TenderBasisDrawer } from "./tender-basis-drawer";

const NOT_SET = <span className="text-ink-muted">Not set</span>;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-3 py-2">
      <dt className="text-caption-m text-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words text-caption-l text-ink">{children}</dd>
    </div>
  );
}

/**
 * What this estimate is priced on, as the estimator set it: who it is for,
 * where, in which currency and units, on what contract basis and by when.
 * A blank fact says "Not set"; it never looks like a value.
 */
export function TenderBasis({ proposal }: { proposal: Proposal }) {
  const canEdit = useAbility().can("update", "proposals");
  const [editing, setEditing] = useState(false);
  const due = proposal.dueAt ? dueState(proposal.dueAt, proposal.dueTimezone) : null;
  const country = proposal.country ? countries.find((c) => c.code === proposal.country)?.name ?? proposal.country : null;

  return (
    <section id="tender-basis" aria-labelledby="basis-heading" tabIndex={-1} className="scroll-mt-32 border border-line p-4 outline-none focus-visible:border-primary-500">
      <div className="flex items-center justify-between gap-2">
        <h2 id="basis-heading" className="text-caption-l font-semibold text-ink">Basis</h2>
        {canEdit ? (
          <Button size="sm" variant="ghost" className="-mr-3" onClick={() => setEditing(true)}>
            Edit
          </Button>
        ) : null}
      </div>
      <dl className="mt-1 divide-y divide-line-hair">
        <Fact label="Price due">
          {due ? (
            <>
              <span className="tabular-nums">{due.label}</span>
              <span className="block text-caption-m text-ink-muted">{due.relative}</span>
            </>
          ) : NOT_SET}
        </Fact>
        <Fact label="Client">
          {proposal.clientName}
          {proposal.clientContact ? <span className="block text-caption-m text-ink-muted">Contact: {proposal.clientContact}</span> : null}
          {proposal.clientEmail ? <span className="block text-caption-m text-ink-muted">{proposal.clientEmail}</span> : null}
          {proposal.clientPhone ? <span className="block text-caption-m tabular-nums text-ink-muted">{proposal.clientPhone}</span> : null}
        </Fact>
        <Fact label="Site">
          {proposal.location ?? NOT_SET}
          {country ? <span className="block text-caption-m text-ink-muted">{country}</span> : null}
        </Fact>
        <Fact label="Currency, units">
          {proposal.currency}, {UNITS_LABEL[proposal.units].toLowerCase()}
        </Fact>
        <Fact label="Contract basis">{proposal.contractBasis ? CONTRACT_BASIS_LABEL[proposal.contractBasis] : NOT_SET}</Fact>
        <Fact label="Estimator">{proposal.ownerName ?? NOT_SET}</Fact>
        <Fact label="Trades">
          {proposal.targetTrades.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {proposal.targetTrades.map((trade) => (
                <li key={trade} className="border border-line bg-grey-50 px-2 py-0.5 text-caption-m text-ink-subtle">{trade}</li>
              ))}
            </ul>
          ) : NOT_SET}
        </Fact>
        <Fact label="Constraints">
          {proposal.constraints ? <span className="whitespace-pre-line">{proposal.constraints}</span> : NOT_SET}
        </Fact>
      </dl>
      {canEdit ? <TenderBasisDrawer proposal={proposal} open={editing} onOpenChange={setEditing} /> : null}
    </section>
  );
}
TenderBasis.displayName = "TenderBasis";
