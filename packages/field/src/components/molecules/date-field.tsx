import { CONTROL_CLASS, FieldLabel, Text } from "@/components/atoms";
import { cn } from "@/lib/utils";
import { isIsoDate, localIsoDate } from "@/lib/dates";
interface DateFieldProps {
    label: string;
    /** `YYYY-MM-DD`, or "" when no date is set. */
    value: string;
    onChange: (value: string) => void;
    /** Offers "Clear" and a "No date" placeholder. */
    optional?: boolean;
    placeholder?: string;
    minimumDate?: Date;
    error?: string;
}
/**
 * The browser's own date control.
 *
 * The native field renders `@expo/ui`'s picker, whose web build returns null, so
 * on web the calendar never appeared and the field looked like it opened into
 * nothing. `input[type=date]` already speaks `YYYY-MM-DD`, which is the value
 * shape this field has always exchanged.
 */
export function DateField({ label, value, onChange, optional = false, placeholder, minimumDate, error }: DateFieldProps) {
    return (<div className="flex flex-col gap-2">
      <FieldLabel>{label}</FieldLabel>
      <div className="flex items-center gap-2">
        <input type="date" aria-label={label} value={isIsoDate(value) ? value : ""} min={minimumDate ? localIsoDate(minimumDate) : undefined} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className={cn(CONTROL_CLASS, "min-w-0 flex-1", error && "border-error-500")}/>
        {optional && isIsoDate(value) ? (<button type="button" aria-label={`Clear ${label}`} onClick={() => onChange("")} className="min-h-12 px-3 text-sm font-semibold text-primary-500">
            Clear
          </button>) : null}
      </div>
      {error ? <Text tone="danger" className="text-xs">{error}</Text> : null}
    </div>);
}
