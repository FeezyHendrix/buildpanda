import { useState, type ReactNode } from "react";
import type { ReportScheduleView, SaveReportScheduleInput, SchedulePerson } from "@/api/daily-log-report-schedule";
import { Button } from "@/components/atoms/button";
import { MultiSearchableSelect, type MultiSelectItem } from "@/components/atoms/multi-searchable-select";
import { Select } from "@/components/atoms/select";
import { Spinner } from "@/components/atoms/spinner";
import { QueryError } from "@/components/molecules/query-error";
import {
  useDailyLogReportSchedule,
  useSaveDailyLogReportSchedule,
  useSendDailyLogReportNow,
} from "@/hooks/use-daily-log-report-schedule";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { FIELD_LABEL_CLASS, SaveRow, SettingsCard } from "../settings-tabs";
import { FREQUENCY_OPTIONS, FrequencyPicker, WeekdayPicker } from "./choice-pickers";
import { DeliveryList } from "./delivery-list";
import { OutsideEmails } from "./outside-emails";

const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, "0")}:00` }));

function personItems(people: SchedulePerson[]): MultiSelectItem[] {
  return people.map((p) => ({
    value: p.userId,
    label: p.name,
    meta: p.inWorkspace && p.onProject ? "Workspace, on the project" : p.inWorkspace ? "Workspace" : "On the project",
  }));
}

function namesOf(ids: string[], people: SchedulePerson[]): string {
  const byId = new Map(people.map((p) => [p.userId, p.name]));
  return ids.map((id) => byId.get(id) ?? "Someone no longer on the project").join(", ");
}

function toInput(view: ReportScheduleView): SaveReportScheduleInput {
  const { frequency, sendWeekdays, siteWeekdays, sendHour, contributorIds, recipientIds, externalEmails } = view.schedule;
  return { frequency, sendWeekdays, siteWeekdays, sendHour, contributorIds, recipientIds, externalEmails };
}

function Field({ label, help, htmlFor, children }: { label: string; help?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div>
        {htmlFor ? <label htmlFor={htmlFor} className={FIELD_LABEL_CLASS}>{label}</label> : <p className={FIELD_LABEL_CLASS}>{label}</p>}
        {help ? <p className="mt-0.5 text-xs text-ink-muted text-pretty">{help}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** Shown only to the company's managers, who may change it; the server checks the same. */
function ScheduleForm({ projectId, view }: { projectId: string; view: ReportScheduleView }) {
  const saved = toInput(view);
  const [draft, setDraft] = useState<SaveReportScheduleInput>(saved);
  const save = useSaveDailyLogReportSchedule(projectId);
  const sendNow = useSendDailyLogReportNow(projectId);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const items = personItems(view.people);
  const set = <K extends keyof SaveReportScheduleInput>(key: K, value: SaveReportScheduleInput[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  function changeFrequency(frequency: SaveReportScheduleInput["frequency"]): void {
    // Weekly and fortnightly go out on one day; keep the first chosen day.
    const sendWeekdays = (frequency === "weekly" || frequency === "fortnightly") ? draft.sendWeekdays.slice(0, 1) : draft.sendWeekdays;
    setDraft((d) => ({ ...d, frequency, sendWeekdays: sendWeekdays.length > 0 ? sendWeekdays : [5] }));
  }

  function handleSave(): void {
    save.mutate(draft, { onSuccess: () => toast("Report schedule saved.", "success") });
  }

  function handleSendNow(): void {
    sendNow.mutate(undefined, {
      onSuccess: (d) =>
        d.status === "failed"
          ? toast("The report could not be sent. Check who receives it and try again.", "error")
          : toast(`Report sent to ${d.recipientCount === 1 ? "1 person" : `${d.recipientCount} people`}.`, "success"),
      onError: (e) => toast(getApiErrorMessage(e, "The report could not be sent."), "error"),
    });
  }

  const help = FREQUENCY_OPTIONS.find((o) => o.value === draft.frequency)?.help;
  const neverSaved = view.schedule.updatedAt === null;

  return (
    <SettingsCard
      title="Scheduled site reports"
      description="Everyone's daily log entries, compiled into one report and emailed on the rhythm you set."
      action={(
        <Button
          type="button"
          variant="secondary"
          size="md"
          className="shrink-0 whitespace-nowrap"
          disabled={dirty || neverSaved}
          title={neverSaved || dirty ? "Save the schedule first" : undefined}
          loading={sendNow.isPending}
          onClick={handleSendNow}
        >
          Send now
        </Button>
      )}
    >
      <div className="mt-6 flex flex-col gap-6">
        <Field label="Who must log" help="Their entries go into one report. Anyone who writes nothing on a site day is named in it.">
          <div className="max-w-md">
            <MultiSearchableSelect items={items} values={draft.contributorIds} onChange={(v) => set("contributorIds", v)} placeholder="Choose who must log" searchPlaceholder="Search people" emptyText="No people found" />
          </div>
          {draft.contributorIds.length > 1 ? <p className="text-xs text-ink-muted">{namesOf(draft.contributorIds, view.people)}</p> : null}
        </Field>

        <Field label="Site days" help="The days people are expected to log.">
          <WeekdayPicker label="Site days" value={draft.siteWeekdays} onChange={(v) => set("siteWeekdays", v)} />
        </Field>

        <Field label="How often" help={help}>
          <FrequencyPicker value={draft.frequency} onChange={changeFrequency} />
          {draft.frequency === "weekly" || draft.frequency === "fortnightly" ? (
            <WeekdayPicker label="Report day" single value={draft.sendWeekdays} onChange={(v) => set("sendWeekdays", v)} />
          ) : null}
          {draft.frequency === "custom" ? (
            <WeekdayPicker label="Report days" value={draft.sendWeekdays} onChange={(v) => set("sendWeekdays", v)} />
          ) : null}
        </Field>

        {draft.frequency === "off" ? null : (
          <Field label="Send at" help="Lagos time." htmlFor="report-send-hour">
            <div className="w-32">
              <Select id="report-send-hour" options={HOURS} value={String(draft.sendHour)} onChange={(v) => set("sendHour", Number(v ?? 18))} />
            </div>
          </Field>
        )}

        <Field label="Who receives it" help="Anyone in your workspace or on this project. Outside addresses get the report by email without an account.">
          <div className="max-w-md">
            <MultiSearchableSelect items={items} values={draft.recipientIds} onChange={(v) => set("recipientIds", v)} placeholder="Choose who receives it" searchPlaceholder="Search people" emptyText="No people found" />
          </div>
          {draft.recipientIds.length > 1 ? <p className="text-xs text-ink-muted">{namesOf(draft.recipientIds, view.people)}</p> : null}
          <OutsideEmails value={draft.externalEmails} onChange={(v) => set("externalEmails", v)} />
        </Field>
      </div>

      <SaveRow dirty={dirty} loading={save.isPending} error={save.error} onSave={handleSave} />

      <div className="mt-8 border-t border-[#F0F0F0] pt-5">
        <h3 className="text-sm font-semibold text-[#1E1E1E]">Recent sends</h3>
        <DeliveryList deliveries={view.deliveries} />
      </div>
    </SettingsCard>
  );
}

export function ReportScheduleCard({ projectId }: { projectId: string }) {
  const { data, isPending, error, refetch } = useDailyLogReportSchedule(projectId);
  if (error) return <QueryError error={error} retry={refetch} noun="the report schedule" />;
  if (isPending || !data) {
    return (
      <div className="flex h-32 items-center justify-center border border-[#EBEBEB] bg-white">
        <Spinner size="md" />
      </div>
    );
  }
  // A saved schedule remounts the form, so the draft always starts from what is stored.
  return <ScheduleForm key={data.schedule.updatedAt ?? "new"} projectId={projectId} view={data} />;
}

ReportScheduleCard.displayName = "ReportScheduleCard";
