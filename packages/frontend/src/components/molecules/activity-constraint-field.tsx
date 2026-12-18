import { Label } from "@/components/atoms/label";
import { Select } from "@/components/atoms/select";
import { INPUT_CLASS } from "@/components/atoms/input";
import type { ConstraintType } from "@/lib/project-types";

export const CONSTRAINT_LABEL: Record<ConstraintType, string> = {
  ASAP: "As soon as possible",
  SNET: "Start no earlier than",
  SNLT: "Start no later than",
  FNET: "Finish no earlier than",
  FNLT: "Finish no later than",
  MSO: "Must start on",
  MFO: "Must finish on",
};

const OPTIONS = (Object.keys(CONSTRAINT_LABEL) as ConstraintType[]).map((value) => ({ value, label: CONSTRAINT_LABEL[value] }));

export interface ConstraintValue {
  type: ConstraintType;
  /** `yyyy-mm-dd`; empty for as soon as possible. */
  date: string;
}

/**
 * When the activity may be placed, as Microsoft Project's Task Information
 * sets it. "As soon as possible" lets its links place it; the others hold it
 * to a date. Moving the bar sets "Start no earlier than" by itself.
 */
export function ActivityConstraintField({ value, onChange }: { value: ConstraintValue; onChange(next: ConstraintValue): void }) {
  const needsDate = value.type !== "ASAP";
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="activity-constraint">Scheduling constraint</Label>
        <Select
          id="activity-constraint"
          options={OPTIONS}
          value={value.type}
          onChange={(type) => type && onChange({ type: type as ConstraintType, date: type === "ASAP" ? "" : value.date })}
        />
      </div>
      {needsDate ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="activity-constraint-date">Constraint date</Label>
          <input
            id="activity-constraint-date"
            type="date"
            value={value.date}
            onChange={(e) => onChange({ ...value, date: e.target.value })}
            aria-invalid={!value.date || undefined}
            className={INPUT_CLASS}
          />
        </div>
      ) : (
        <p className="self-end pb-2.5 text-xs text-ink-muted">Its links decide when it starts.</p>
      )}
    </div>
  );
}

ActivityConstraintField.displayName = "ActivityConstraintField";
