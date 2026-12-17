import { Label } from "@/components/atoms/label";
import { INPUT_CLASS } from "@/components/atoms/input";
import { cn } from "@/lib/utils";

export interface ActivityMeasure {
  plannedQuantity: string;
  quantityUnit: string;
  plannedHours: string;
}

interface ActivityProgressFieldsProps {
  percentComplete: string;
  onPercentChange: (value: string) => void;
  measure: ActivityMeasure;
  onMeasureChange: (patch: Partial<ActivityMeasure>) => void;
}

/**
 * The activity's percentage, and the plan the daily logs are measured against:
 * the quantity it will put in place and the labour hours it needs.
 */
export function ActivityProgressFields({ percentComplete, onPercentChange, measure, onMeasureChange }: ActivityProgressFieldsProps) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="activity-progress">Progress ({percentComplete}%)</Label>
        <div className="flex items-center gap-3">
          <input
            id="activity-progress"
            type="range"
            min={0}
            max={100}
            step={5}
            value={percentComplete}
            onChange={(e) => onPercentChange(e.target.value)}
            className="flex-1 accent-primary-500"
          />
          <input
            aria-label="Percent complete"
            type="number"
            min={0}
            max={100}
            step={1}
            value={percentComplete}
            onChange={(e) => onPercentChange(e.target.value)}
            className={cn(INPUT_CLASS, "w-20 tabular-nums")}
          />
        </div>
        <p className="text-xs text-ink-muted">The daily logs update this; a change you make here is kept on the activity's record.</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2 flex flex-col gap-1.5">
          <Label htmlFor="activity-planned-quantity">Planned quantity <span className="font-normal text-ink-muted">(optional)</span></Label>
          <div className="flex gap-2">
            <input
              id="activity-planned-quantity"
              type="number"
              min={0}
              inputMode="decimal"
              placeholder="e.g. 140"
              value={measure.plannedQuantity}
              onChange={(e) => onMeasureChange({ plannedQuantity: e.target.value })}
              className={cn(INPUT_CLASS, "min-w-0 flex-1 tabular-nums")}
            />
            <input
              aria-label="Quantity unit"
              placeholder="m2"
              maxLength={30}
              value={measure.quantityUnit}
              onChange={(e) => onMeasureChange({ quantityUnit: e.target.value })}
              className={cn(INPUT_CLASS, "w-20")}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="activity-planned-hours">Planned hours <span className="font-normal text-ink-muted">(optional)</span></Label>
          <input
            id="activity-planned-hours"
            type="number"
            min={0}
            inputMode="decimal"
            placeholder="e.g. 320"
            value={measure.plannedHours}
            onChange={(e) => onMeasureChange({ plannedHours: e.target.value })}
            className={cn(INPUT_CLASS, "tabular-nums")}
          />
        </div>
      </div>
    </>
  );
}

ActivityProgressFields.displayName = "ActivityProgressFields";

const numberOrNull = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Math.max(0, Number(v)));

export function measureFrom(values: { plannedQuantity?: number | null; quantityUnit?: string | null; plannedHours?: number | null } | null | undefined): ActivityMeasure {
  return {
    plannedQuantity: values?.plannedQuantity == null ? "" : String(values.plannedQuantity),
    quantityUnit: values?.quantityUnit ?? "",
    plannedHours: values?.plannedHours == null ? "" : String(values.plannedHours),
  };
}

export function measureTo(measure: ActivityMeasure) {
  return {
    plannedQuantity: numberOrNull(measure.plannedQuantity),
    quantityUnit: measure.quantityUnit.trim() || null,
    plannedHours: numberOrNull(measure.plannedHours),
  };
}
