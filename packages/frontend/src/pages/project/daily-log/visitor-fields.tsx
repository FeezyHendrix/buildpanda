import { X } from "lucide-react";
import { INPUT_SM_CLASS } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import type { VisitorDraft } from "@/api/daily-log-records";
import { cn } from "@/lib/utils";

export const EMPTY_VISITOR: VisitorDraft = { name: "", company: null, purpose: null, timeIn: null, timeOut: null };

interface VisitorFieldsProps {
  value: VisitorDraft[];
  onChange: (next: VisitorDraft[]) => void;
}

function VisitorRow({ index, visitor, onChange, onRemove }: { index: number; visitor: VisitorDraft; onChange: (v: VisitorDraft) => void; onRemove: () => void }) {
  const id = (field: string) => `visitor-${index}-${field}`;
  const set = (field: keyof VisitorDraft) => (event: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...visitor, [field]: event.target.value || (field === "name" ? "" : null) });
  return (
    <li className="flex flex-col gap-2 border border-[#EBEBEB] bg-white p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-grey-450">Visitor {index + 1}</span>
        <button type="button" onClick={onRemove} aria-label={`Remove visitor ${index + 1}`} className="-my-1 -mr-1 flex size-8 items-center justify-center text-grey-450 outline-none hover:text-black-500 focus-visible:ring-2 focus-visible:ring-gray-900/10">
          <X className="size-4" strokeWidth={1.5} />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label htmlFor={id("name")} className="text-xs">Name</Label>
          <input id={id("name")} value={visitor.name} onChange={set("name")} placeholder="Who came" className={cn(INPUT_SM_CLASS, "mt-1")} />
        </div>
        <div>
          <Label htmlFor={id("company")} className="text-xs">Company</Label>
          <input id={id("company")} value={visitor.company ?? ""} onChange={set("company")} placeholder="Optional" className={cn(INPUT_SM_CLASS, "mt-1")} />
        </div>
        <div className="col-span-2">
          <Label htmlFor={id("purpose")} className="text-xs">Why they came</Label>
          <input id={id("purpose")} value={visitor.purpose ?? ""} onChange={set("purpose")} placeholder="Inspection, site meeting, delivery" className={cn(INPUT_SM_CLASS, "mt-1")} />
        </div>
        <div>
          <Label htmlFor={id("in")} className="text-xs">Arrived</Label>
          <input id={id("in")} type="time" value={visitor.timeIn ?? ""} onChange={set("timeIn")} className={cn(INPUT_SM_CLASS, "mt-1")} />
        </div>
        <div>
          <Label htmlFor={id("out")} className="text-xs">Left</Label>
          <input id={id("out")} type="time" value={visitor.timeOut ?? ""} onChange={set("timeOut")} className={cn(INPUT_SM_CLASS, "mt-1")} />
        </div>
      </div>
    </li>
  );
}

/** People who came to site that day and were not on the crew. Optional. */
export function VisitorFields({ value, onChange }: VisitorFieldsProps) {
  const update = (index: number, next: VisitorDraft) => onChange(value.map((v, i) => (i === index ? next : v)));
  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {value.map((visitor, index) => (
            <VisitorRow key={index} index={index} visitor={visitor} onChange={(next) => update(index, next)} onRemove={() => onChange(value.filter((_, i) => i !== index))} />
          ))}
        </ul>
      ) : null}
      <button type="button" onClick={() => onChange([...value, { ...EMPTY_VISITOR }])} className="self-start text-xs font-semibold text-black-500 underline-offset-2 hover:underline">
        {value.length > 0 ? "Add another visitor" : "Add a visitor"}
      </button>
    </div>
  );
}

VisitorFields.displayName = "VisitorFields";
