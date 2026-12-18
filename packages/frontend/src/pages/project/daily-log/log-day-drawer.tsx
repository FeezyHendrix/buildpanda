import { useEffect, useState } from "react";
import { INPUT_CLASS } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import { FormDrawer } from "@/components/molecules/form-drawer";
import { WEATHER_LABEL } from "@/components/molecules/weather-condition-icon";
import { RichTextField } from "@/components/molecules/rich-text-field";
import { useAddDailyLogEntry, useUpsertDailyLog } from "@/hooks/use-daily-logs";
import { useEscalationRecipients } from "@/hooks/use-daily-log-records";
import type { EscalationDraft, VisitorDraft } from "@/api/daily-log-records";
import { EscalationFields } from "./escalation-fields";
import { VisitorFields } from "./visitor-fields";
import { useCurrentWeather } from "@/hooks/use-weather";
import { getApiErrorMessage } from "@/lib/api-error";
import type { DailyLogDay } from "@/lib/project-types";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  DayConditionsFields,
  EMPTY_CONDITIONS,
  conditionsFromDay,
  conditionsPayload,
  describeConditions,
  hasConditions,
  type DayConditions,
} from "./day-conditions";

interface LogDayDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  today: string;
  /** The day the drawer opens on. */
  date: string;
  /** Days already in the diary, so a day's recorded conditions are shown and not asked for twice. */
  days: DailyLogDay[];
  /** Working days with no log, offered as one-click choices so gaps get filled. */
  missedDates?: string[];
  /** Called once an entry is saved, so the page can look for records the entry points to. */
  onEntrySaved?: (entry: { id: string; logDate: string }) => void;
  /** A head count read from the entry: the details open with it filled in, ready to check and save. */
  workersPresent?: string;
}

const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const longDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

function shiftDay(iso: string, by: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + by);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-[#EEEEEE] pt-5 first:border-t-0 first:pt-0">
      <div>
        <h3 className="text-caption-l font-semibold text-black-500">{title}</h3>
        {hint ? <p className="mt-0.5 text-xs text-grey-450 text-pretty">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Logging a day: pick the day and write what happened. That is the whole task.
 * The weather comes from the site forecast and is saved with the entry; crew
 * and hours are one optional line that opens on request.
 */
export function LogDayDrawer({ open, onOpenChange, projectId, today, date, days, missedDates = [], onEntrySaved, workersPresent }: LogDayDrawerProps) {
  const [logDate, setLogDate] = useState(date);
  const [conditions, setConditions] = useState<DayConditions>(EMPTY_CONDITIONS);
  const [editingConditions, setEditingConditions] = useState(false);
  const [conditionsTouched, setConditionsTouched] = useState(false);
  const [html, setHtml] = useState("");
  const [text, setText] = useState("");
  const [visitors, setVisitors] = useState<VisitorDraft[]>([]);
  const [escalations, setEscalations] = useState<EscalationDraft[]>([]);
  const [error, setError] = useState<string | null>(null);

  const upsert = useUpsertDailyLog();
  const addEntry = useAddDailyLogEntry();
  const weather = useCurrentWeather(projectId, open);
  const recipients = useEscalationRecipients(projectId, escalations.length > 0);

  const day = days.find((d) => d.logDate === logDate);
  const recorded = hasConditions(day);
  // The details are optional and start closed: logging a day is writing what happened.
  const showFields = editingConditions;
  const isToday = logDate === today;
  const live = isToday ? weather.data : undefined;

  // a fresh form each time the drawer opens
  useEffect(() => {
    if (!open) return;
    setLogDate(date);
    setHtml("");
    setText("");
    setVisitors([]);
    setEscalations([]);
    setError(null);
  }, [open, date]);

  // the conditions follow the chosen day: what is recorded, else today's live weather, else blank
  useEffect(() => {
    if (!open) return;
    setEditingConditions(false);
    setConditionsTouched(false);
    if (day && recorded) setConditions(conditionsFromDay(day));
    else if (live) {
      setConditions({ ...EMPTY_CONDITIONS, weatherCondition: live.condition, temperatureC: String(live.temperatureC), precipitationMm: String(live.precipitationMm), windKph: String(live.windKph) });
    } else setConditions(EMPTY_CONDITIONS);
    if (workersPresent) {
      setConditions((current) => ({ ...current, workersPresent }));
      setEditingConditions(true);
      setConditionsTouched(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, logDate, recorded, Boolean(live), workersPresent]);

  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(logDate) && logDate <= today;
  const listedVisitors = visitors.filter((v) => v.name.trim());
  const listedEscalations = escalations.filter((e) => e.title.trim());
  const hasLists = listedVisitors.length > 0 || listedEscalations.length > 0;
  const hasEntry = text.trim().length > 0 || hasLists;
  // Conditions are saved when the person changed them, and today's forecast is
  // saved with the first entry of the day so the weather is on record with no typing.
  const saveConditions = (showFields && conditionsTouched) || (!recorded && Boolean(live) && hasEntry);
  const canSubmit = validDate && (hasEntry || (showFields && conditionsTouched));
  const submitting = upsert.isPending || addEntry.isPending;
  const dirty = hasEntry || conditionsTouched || visitors.length > 0 || escalations.length > 0;

  async function handleSubmit() {
    if (!canSubmit) return;
    setError(null);
    try {
      if (saveConditions) await upsert.mutateAsync({ projectId, logDate, ...conditionsPayload(conditions) });
      if (hasEntry) {
        const entry = await addEntry.mutateAsync({
          projectId,
          logDate,
          bodyHtml: text.trim() ? html : null,
          bodyText: text,
          ...(listedVisitors.length > 0 ? { visitors: listedVisitors } : {}),
          ...(listedEscalations.length > 0 ? { escalations: listedEscalations } : {}),
        });
        onEntrySaved?.({ id: entry.id, logDate });
      }
      toast(hasEntry ? `Your log for ${shortDate(logDate)} was added` : `${shortDate(logDate)} was updated`, "success");
      onOpenChange(false);
    } catch (err) {
      // the conditions may be saved even when the entry is not: say which step failed so nothing is typed twice
      setError(getApiErrorMessage(err, "Could not save the log. Your text is still here; try again."));
    }
  }

  const quickDays = [
    { iso: today, label: "Today" },
    { iso: shiftDay(today, -1), label: "Yesterday" },
    ...missedDates
      .filter((iso) => iso !== today && iso !== shiftDay(today, -1))
      .slice(-3)
      .map((iso) => ({ iso, label: shortDate(iso) })),
  ];

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Log a day"
      description="Write what happened on site. An entry is a record: it can be voided later, not edited."
      submitLabel={showFields && !hasEntry ? "Save changes" : "Save log"}
      submitDisabled={!canSubmit}
      submitting={submitting}
      dirty={dirty}
      onDiscard={() => onOpenChange(false)}
      error={error}
      onSubmit={() => void handleSubmit()}
      className="w-[min(600px,100vw)]"
      bodyClassName="gap-5"
    >
      <Section title="Day">
        <div className="flex flex-wrap items-center gap-2">
          {quickDays.map((choice) => (
            <button
              key={choice.iso}
              type="button"
              aria-pressed={logDate === choice.iso}
              onClick={() => setLogDate(choice.iso)}
              className={cn(
                "whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/10",
                logDate === choice.iso ? "border-[#111827] bg-[#111827] text-white" : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]",
              )}
            >
              {choice.label}
            </button>
          ))}
          <div className="ml-auto w-44">
            <Label htmlFor="log-date" className="sr-only">
              Another date
            </Label>
            <input id="log-date" type="date" value={logDate} max={today} onChange={(e) => setLogDate(e.target.value)} aria-invalid={!validDate || undefined} className={cn(INPUT_CLASS, "h-9")} />
          </div>
        </div>
        {validDate ? (
          missedDates.includes(logDate) ? (
            <p className="text-xs text-grey-450">{longDate(logDate)} has no log yet.</p>
          ) : null
        ) : (
          <p role="alert" className="text-xs text-negative-600">
            A daily log records a day that has happened. Pick today or an earlier date.
          </p>
        )}
      </Section>

      <Section title="What happened">
        <RichTextField
          value={html}
          onChange={setHtml}
          onChangeText={setText}
          projectId={projectId}
          placeholder="The work done, deliveries, and anything that held the job up. Use the picture button to add photos."
        />
      </Section>

      <Section title="Visitors" hint="Optional. People who came to site and were not on the crew.">
        <VisitorFields value={visitors} onChange={setVisitors} />
      </Section>

      <Section title="Escalations" hint="Optional. Each issue goes to the person you pick, or to the project managers, and stays open until someone resolves it.">
        <EscalationFields value={escalations} onChange={setEscalations} recipients={recipients.data ?? []} />
      </Section>

      <Section title="Weather, crew and hours" hint={showFields ? "Optional. One record for the whole team." : undefined}>
        {showFields ? (
          <DayConditionsFields
            // a new day starts from the forecast line again
            key={logDate}
            weatherFromForecast={Boolean(live) && !recorded}
            value={conditions}
            onChange={(next) => {
              setConditions(next);
              setConditionsTouched(true);
            }}
            onUseLiveWeather={
              live
                ? () => {
                    setConditions({ ...conditions, weatherCondition: live.condition, temperatureC: String(live.temperatureC), precipitationMm: String(live.precipitationMm), windKph: String(live.windKph) });
                    setConditionsTouched(true);
                  }
                : undefined
            }
          />
        ) : (
          <div className="flex items-center justify-between gap-3 border border-[#EBEBEB] bg-[#FAFAFA] px-3 py-2.5">
            <p className="min-w-0 truncate text-caption-l text-black-500">
              {recorded && day ? (
                describeConditions(day)
              ) : live ? (
                <>
                  {WEATHER_LABEL[live.condition]}, {Math.round(live.temperatureC)}°
                  <span className="text-grey-450"> · from the site forecast, saved with your entry</span>
                </>
              ) : (
                <span className="text-grey-450">Not recorded for this day</span>
              )}
            </p>
            <button type="button" onClick={() => setEditingConditions(true)} className="shrink-0 text-xs font-semibold text-black-500 underline-offset-2 hover:underline">
              {recorded ? "Edit" : "Add crew and hours"}
            </button>
          </div>
        )}
      </Section>
    </FormDrawer>
  );
}

LogDayDrawer.displayName = "LogDayDrawer";
