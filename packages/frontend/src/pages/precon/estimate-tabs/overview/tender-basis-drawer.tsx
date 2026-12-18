import { useEffect, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { CountrySelect } from "@/components/atoms/country-select";
import { Input, INPUT_CLASS } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import { Select } from "@/components/atoms/select";
import { FormDrawer } from "@/components/molecules/form-drawer";
import type { Proposal } from "@/api/proposals";
import { CONTRACT_BASES, MEASUREMENT_UNITS, type ContractBasis, type MeasurementUnits } from "@/api/tenders";
import { useActiveOrganizationId, useMembers } from "@/hooks/use-organization";
import { useUpdateTender } from "@/hooks/use-tender";
import { getApiErrorMessage } from "@/lib/api-error";
import { countries } from "@/lib/countries";
import { CURRENCY_CODES } from "@/lib/currency";
import { CONTRACT_BASIS_LABEL, fromZonedInput, timeZoneOptions, toZonedInput, UNITS_LABEL } from "@/lib/tender-meta";
import { cn } from "@/lib/utils";

const ownZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

interface Draft {
  clientName: string;
  clientContact: string;
  clientEmail: string;
  clientPhone: string;
  location: string;
  country: string | null;
  currency: string;
  units: MeasurementUnits;
  contractBasis: ContractBasis | null;
  dueLocal: string;
  dueTimezone: string;
  ownerId: string | null;
  targetTrades: string[];
  constraints: string;
}

function draftOf(p: Proposal): Draft {
  const zone = p.dueTimezone ?? ownZone();
  return {
    clientName: p.clientName,
    clientContact: p.clientContact ?? "",
    clientEmail: p.clientEmail ?? "",
    clientPhone: p.clientPhone ?? "",
    location: p.location ?? "",
    country: p.country,
    currency: p.currency,
    units: p.units,
    contractBasis: p.contractBasis,
    dueLocal: p.dueAt ? toZonedInput(p.dueAt, zone) : "",
    dueTimezone: zone,
    ownerId: p.ownerId,
    targetTrades: p.targetTrades,
    constraints: p.constraints ?? "",
  };
}

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-caption-m text-ink-muted">{hint}</p> : null}
    </div>
  );
}

/** Trades as small tags: type one and press Enter or a comma; Backspace on an empty box removes the last. */
function TradesInput({ value, onChange }: { value: string[]; onChange(next: string[]): void }) {
  const [text, setText] = useState("");
  function add(raw: string) {
    const trade = raw.trim().replace(/,+$/, "").slice(0, 60);
    if (trade && !value.some((t) => t.toLowerCase() === trade.toLowerCase()) && value.length < 30) onChange([...value, trade]);
    setText("");
  }
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add(text);
    } else if (event.key === "Backspace" && text === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }
  return (
    <div className={cn(INPUT_CLASS, "flex h-auto min-h-10 flex-wrap items-center gap-1.5 py-1.5")}>
      {value.map((trade) => (
        <span key={trade} className="flex items-center gap-1 border border-line bg-grey-50 py-0.5 pl-2 pr-1 text-caption-m text-ink-subtle">
          {trade}
          <button type="button" aria-label={`Remove ${trade}`} onClick={() => onChange(value.filter((t) => t !== trade))} className="p-0.5 text-ink-muted outline-none hover:text-ink focus-visible:text-ink">
            <X className="size-3" strokeWidth={2} aria-hidden="true" />
          </button>
        </span>
      ))}
      <input
        id="basis-trades"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => add(text)}
        placeholder={value.length === 0 ? "Blockwork, joinery, electrical" : ""}
        className="min-w-24 flex-1 bg-transparent text-caption-l outline-none placeholder:text-[#B0B0B0]"
      />
    </div>
  );
}

/** Edit what an estimate is priced on. One save; the change is recorded in the estimate's history. */
export function TenderBasisDrawer({ proposal, open, onOpenChange }: { proposal: Proposal; open: boolean; onOpenChange(open: boolean): void }) {
  const update = useUpdateTender(proposal.id);
  const { data: membersData } = useMembers(useActiveOrganizationId());
  const [draft, setDraft] = useState<Draft>(() => draftOf(proposal));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  // each opening starts from what is saved, never from an abandoned edit
  useEffect(() => {
    if (open) setDraft(draftOf(proposal));
  }, [open, proposal]);

  const dueAt = draft.dueLocal ? fromZonedInput(draft.dueLocal, draft.dueTimezone) : null;
  const valid = draft.clientName.trim().length > 0 && (!draft.dueLocal || dueAt !== null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(proposal));

  async function submit() {
    if (!valid) return;
    await update.mutateAsync({
      clientName: draft.clientName.trim(),
      clientContact: draft.clientContact.trim() || null,
      clientEmail: draft.clientEmail.trim() || null,
      clientPhone: draft.clientPhone.trim() || null,
      location: draft.location.trim() || null,
      ...(draft.country ? { country: draft.country } : {}),
      currency: draft.currency,
      units: draft.units,
      contractBasis: draft.contractBasis,
      dueAt,
      dueTimezone: dueAt ? draft.dueTimezone : null,
      ownerId: draft.ownerId,
      targetTrades: draft.targetTrades,
      constraints: draft.constraints.trim() || null,
    });
    onOpenChange(false);
  }

  const members = (membersData?.members ?? []).map((m) => ({ value: m.userId, label: m.user.name }));

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Edit the basis"
      description="What this estimate is priced on. Changes are recorded in its history."
      submitLabel="Save basis"
      submitDisabled={!valid || !dirty}
      submitting={update.isPending}
      dirty={dirty}
      error={update.isError ? getApiErrorMessage(update.error, "The basis was not saved. Try again.") : null}
      onSubmit={submit}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_11rem]">
        <Field label="Price due" htmlFor="basis-due" hint="The date and time the client expects the price.">
          <input id="basis-due" type="datetime-local" value={draft.dueLocal} onChange={(e) => set("dueLocal", e.target.value)} className={INPUT_CLASS} />
        </Field>
        <Field label="Time zone">
          <Select options={timeZoneOptions().map((zone) => ({ value: zone, label: zone.replace(/_/g, " ") }))} value={draft.dueTimezone} onChange={(zone) => set("dueTimezone", zone ?? ownZone())} />
        </Field>
      </div>
      <Field label="Client *" htmlFor="basis-client">
        <Input id="basis-client" value={draft.clientName} onChange={(e) => set("clientName", e.target.value)} />
      </Field>
      <Field label="Named contact" htmlFor="basis-contact" hint="The person at the client who answers questions on this tender.">
        <Input id="basis-contact" value={draft.clientContact} onChange={(e) => set("clientContact", e.target.value)} />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Email" htmlFor="basis-email">
          <Input id="basis-email" type="email" value={draft.clientEmail} onChange={(e) => set("clientEmail", e.target.value)} />
        </Field>
        <Field label="Phone" htmlFor="basis-phone">
          <Input id="basis-phone" value={draft.clientPhone} onChange={(e) => set("clientPhone", e.target.value)} />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Site" htmlFor="basis-site">
          <Input id="basis-site" value={draft.location} onChange={(e) => set("location", e.target.value)} placeholder="City, state" />
        </Field>
        <Field label="Country">
          <CountrySelect value={countries.find((c) => c.code === draft.country) ?? null} onChange={(country) => set("country", country?.code ?? null)} placeholder="Choose a country" />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Currency">
          <Select options={CURRENCY_CODES.map((code) => ({ value: code, label: code }))} value={draft.currency} onChange={(code) => set("currency", code ?? draft.currency)} />
        </Field>
        <Field label="Units">
          <Select options={MEASUREMENT_UNITS.map((u) => ({ value: u, label: UNITS_LABEL[u] }))} value={draft.units} onChange={(u) => set("units", (u as MeasurementUnits | null) ?? "metric")} />
        </Field>
        <Field label="Contract basis">
          <Select options={CONTRACT_BASES.map((b) => ({ value: b, label: CONTRACT_BASIS_LABEL[b] }))} value={draft.contractBasis} onChange={(b) => set("contractBasis", b as ContractBasis | null)} placeholder="Not set" />
        </Field>
      </div>
      <Field label="Estimator" hint="The quantity surveyor responsible for this estimate.">
        <Select options={members} value={draft.ownerId} onChange={(id) => set("ownerId", id)} placeholder="Unassigned" />
      </Field>
      <Field label="Trades" htmlFor="basis-trades" hint="The trades this job needs. Press Enter after each one.">
        <TradesInput value={draft.targetTrades} onChange={(next) => set("targetTrades", next)} />
      </Field>
      <Field label="Constraints" htmlFor="basis-constraints" hint="Access, working hours, programme dates, anything the price depends on.">
        <textarea id="basis-constraints" rows={3} maxLength={2000} value={draft.constraints} onChange={(e) => set("constraints", e.target.value)} className={cn(INPUT_CLASS, "h-auto min-h-20 resize-none py-2")} />
      </Field>
    </FormDrawer>
  );
}
TenderBasisDrawer.displayName = "TenderBasisDrawer";
