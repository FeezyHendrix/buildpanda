import { X } from "lucide-react";
import { INPUT_BASE_CLASS, INPUT_SM_CLASS } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import { Select } from "@/components/atoms/select";
import { Switcher } from "@/components/atoms/switcher";
import type { EscalationDraft, EscalationRecipient } from "@/api/daily-log-records";
import { cn } from "@/lib/utils";

export const EMPTY_ESCALATION: EscalationDraft = { title: "", details: null, priority: "normal", escalatedToId: null };
const MANAGERS = "__managers";

interface EscalationFieldsProps {
  value: EscalationDraft[];
  onChange: (next: EscalationDraft[]) => void;
  recipients: EscalationRecipient[];
}

interface RowProps {
  index: number;
  escalation: EscalationDraft;
  recipients: EscalationRecipient[];
  onChange: (e: EscalationDraft) => void;
  onRemove: () => void;
}

function EscalationRow({ index, escalation, recipients, onChange, onRemove }: RowProps) {
  const id = (field: string) => `escalation-${index}-${field}`;
  const options = [{ value: MANAGERS, label: "The project managers" }, ...recipients.map((p) => ({ value: p.id, label: p.name }))];
  return (
    <li className="flex flex-col gap-2 border border-[#EBEBEB] bg-white p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-grey-450">Escalation {index + 1}</span>
        <button type="button" onClick={onRemove} aria-label={`Remove escalation ${index + 1}`} className="-my-1 -mr-1 flex size-8 items-center justify-center text-grey-450 outline-none hover:text-black-500 focus-visible:ring-2 focus-visible:ring-gray-900/10">
          <X className="size-4" strokeWidth={1.5} />
        </button>
      </div>
      <div>
        <Label htmlFor={id("title")} className="text-xs">Issue</Label>
        <input id={id("title")} value={escalation.title} onChange={(e) => onChange({ ...escalation, title: e.target.value })} placeholder="Scaffold not delivered, work stops Monday" className={cn(INPUT_SM_CLASS, "mt-1")} />
      </div>
      <div>
        <Label htmlFor={id("details")} className="text-xs">What is needed</Label>
        <textarea
          id={id("details")}
          rows={2}
          value={escalation.details ?? ""}
          onChange={(e) => onChange({ ...escalation, details: e.target.value || null })}
          placeholder="Optional. The decision or help you need, and by when."
          className={cn(INPUT_BASE_CLASS, "mt-1 min-h-16 resize-y py-2")}
        />
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <Label htmlFor={id("to")} className="text-xs">Send to</Label>
          <Select
            id={id("to")}
            options={options}
            value={escalation.escalatedToId ?? MANAGERS}
            onChange={(v) => onChange({ ...escalation, escalatedToId: !v || v === MANAGERS ? null : v })}
            className="mt-1"
          />
        </div>
        <div role="group" aria-labelledby={id("urgent")}>
          <p id={id("urgent")} className="text-xs font-medium text-black-500">Urgent</p>
          <Switcher
            className="mt-1"
            value={escalation.priority === "urgent" ? "yes" : "no"}
            onChange={(v) => onChange({ ...escalation, priority: v === "yes" ? "urgent" : "normal" })}
          />
        </div>
      </div>
    </li>
  );
}

/**
 * Issues raised above site level, each written on its own so it can be sent
 * to someone and tracked until it is resolved. Optional.
 */
export function EscalationFields({ value, onChange, recipients }: EscalationFieldsProps) {
  const update = (index: number, next: EscalationDraft) => onChange(value.map((e, i) => (i === index ? next : e)));
  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {value.map((escalation, index) => (
            <EscalationRow key={index} index={index} escalation={escalation} recipients={recipients} onChange={(next) => update(index, next)} onRemove={() => onChange(value.filter((_, i) => i !== index))} />
          ))}
        </ul>
      ) : null}
      <button type="button" onClick={() => onChange([...value, { ...EMPTY_ESCALATION }])} className="self-start text-xs font-semibold text-black-500 underline-offset-2 hover:underline">
        {value.length > 0 ? "Add another escalation" : "Add an escalation"}
      </button>
    </div>
  );
}

EscalationFields.displayName = "EscalationFields";
