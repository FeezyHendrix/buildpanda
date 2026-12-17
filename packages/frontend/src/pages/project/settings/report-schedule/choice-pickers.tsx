import type { ReportFrequency } from "@/api/daily-log-report-schedule";
import { cn } from "@/lib/utils";

const WEEKDAYS = [
  { value: 1, short: "Mon", label: "Monday" },
  { value: 2, short: "Tue", label: "Tuesday" },
  { value: 3, short: "Wed", label: "Wednesday" },
  { value: 4, short: "Thu", label: "Thursday" },
  { value: 5, short: "Fri", label: "Friday" },
  { value: 6, short: "Sat", label: "Saturday" },
  { value: 7, short: "Sun", label: "Sunday" },
] as const;

export const FREQUENCY_OPTIONS: { value: ReportFrequency; label: string; help: string }[] = [
  { value: "off", label: "Off", help: "No report goes out on a schedule." },
  { value: "daily", label: "Daily", help: "Goes out on each site day, covering the days since the last one." },
  { value: "weekly", label: "Weekly", help: "Goes out once a week, covering the last seven days." },
  { value: "fortnightly", label: "Fortnightly", help: "Goes out every second week, covering the last fourteen days." },
  { value: "monthly", label: "Monthly", help: "Goes out on the last day of each month, covering that month." },
  { value: "custom", label: "Chosen days", help: "Goes out on the days you pick, covering the days since the previous one." },
];

const SEGMENT = "px-3 py-1.5 text-xs font-semibold outline-none transition-[background-color,color,transform] duration-150 select-none focus-visible:ring-2 focus-visible:ring-gray-900/10 active:scale-[0.97]";

export function FrequencyPicker({ value, onChange }: { value: ReportFrequency; onChange: (v: ReportFrequency) => void }) {
  return (
    <div role="radiogroup" aria-label="How often" className="inline-flex flex-wrap gap-0 bg-gray-100 p-0.5">
      {FREQUENCY_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(SEGMENT, value === option.value ? "bg-white text-gray-900 shadow-sm" : "bg-transparent text-gray-500 hover:text-gray-900")}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

FrequencyPicker.displayName = "FrequencyPicker";

/** Seven day toggles. `single` makes it pick one day, as a weekly report needs. */
export function WeekdayPicker({
  label,
  value,
  onChange,
  single = false,
}: {
  label: string;
  value: number[];
  onChange: (days: number[]) => void;
  single?: boolean;
}) {
  function toggle(day: number): void {
    if (single) return onChange([day]);
    onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day].sort((a, b) => a - b));
  }
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {WEEKDAYS.map((day) => {
        const on = value.includes(day.value);
        return (
          <button
            key={day.value}
            type="button"
            aria-label={day.label}
            aria-pressed={on}
            onClick={() => toggle(day.value)}
            className={cn(
              "h-9 w-12 border text-xs font-semibold outline-none transition-[background-color,color,transform] duration-150 select-none focus-visible:ring-2 focus-visible:ring-gray-900/10 active:scale-[0.97]",
              on ? "border-[#1E1E1E] bg-[#1E1E1E] text-white" : "border-[#EBEBEB] bg-white text-[#1E1E1E] hover:bg-[#F5F5F5]",
            )}
          >
            {day.short}
          </button>
        );
      })}
    </div>
  );
}

WeekdayPicker.displayName = "WeekdayPicker";

export function dayName(day: number): string {
  return WEEKDAYS.find((d) => d.value === day)?.label ?? "";
}
