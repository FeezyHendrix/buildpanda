import { useState } from "react";
import { ChevronDown, Download, Users } from "lucide-react";
import { Spinner } from "@/components/atoms/spinner";
import { WEATHER_LABEL, WeatherConditionIcon } from "@/components/molecules/weather-condition-icon";
import { useDownloadDailyReport } from "@/hooks/use-daily-logs";
import type { DailyLogDay } from "@/lib/project-types";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { DiaryEntry } from "./diary-entry";

interface DiaryDayProps {
  projectId: string;
  day: DailyLogDay;
  userId: string | null;
  userProfession: string | null;
  canVoidEntry: boolean;
  canGenerateReport: boolean;
  initiallyOpen: boolean;
  onEditHeader: () => void;
}

const ICON_BUTTON =
  "flex size-8 items-center justify-center text-grey-450 outline-none transition-colors hover:bg-[#F5F5F5] hover:text-black-500 focus-visible:ring-2 focus-visible:ring-gray-900/10";

/**
 * One day of the site diary. The header carries the day's facts (weather, who
 * was on site, hours) so a closed day still says what kind of day it was; the
 * written entries sit underneath.
 */
export function DiaryDay({ projectId, day, userId, userProfession, canVoidEntry, canGenerateReport, initiallyOpen, onEditHeader }: DiaryDayProps) {
  const [open, setOpen] = useState(initiallyOpen);
  const downloadReport = useDownloadDailyReport();
  const date = new Date(`${day.logDate}T00:00:00`);
  const dateLabel = date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const short = day.workersExpected > 0 && day.workersPresent < day.workersExpected;
  const entryCount = day.entries.filter((e) => !e.voided).length;

  return (
    <li className={cn(day.voidedAt && "opacity-60")}>
      <div className="flex items-center gap-2 px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10"
        >
          <span className="w-52 shrink-0 text-caption-l font-semibold text-black-500">
            {dateLabel}
            {day.voidedAt ? <span className="ml-2 font-medium text-grey-450">Voided</span> : null}
          </span>
          <span className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-grey-450">
            {day.weatherCondition ? (
              <span className="flex items-center gap-1.5">
                <WeatherConditionIcon condition={day.weatherCondition} className="size-3.5" />
                {WEATHER_LABEL[day.weatherCondition]}
                {day.temperatureC !== null ? <span className="tabular-nums">{Math.round(day.temperatureC)}°</span> : null}
                {day.precipitationMm ? <span className="tabular-nums">{day.precipitationMm} mm</span> : null}
              </span>
            ) : null}
            {day.workersExpected > 0 || day.workersPresent > 0 ? (
              <span className={cn("flex items-center gap-1.5 tabular-nums", short && "font-medium text-black-500")}>
                <Users className="size-3.5" strokeWidth={1.5} aria-hidden />
                {day.workersPresent} of {day.workersExpected} on site
              </span>
            ) : null}
            {day.totalHours > 0 ? <span className="tabular-nums">{day.totalHours} hrs</span> : null}
            <span className="tabular-nums">
              {entryCount} {entryCount === 1 ? "entry" : "entries"}
            </span>
          </span>
        </button>
        {canGenerateReport ? (
          <button
            type="button"
            className={ICON_BUTTON}
            aria-label={`Download the report for ${dateLabel}`}
            title="Download the day's report"
            disabled={downloadReport.isPending}
            onClick={() => downloadReport.mutate({ projectId, logDate: day.logDate }, { onError: () => toast("Could not download report") })}
          >
            {downloadReport.isPending ? <Spinner size="xs" /> : <Download className="size-4" strokeWidth={1.5} />}
          </button>
        ) : null}
        <button type="button" className={ICON_BUTTON} aria-label={open ? `Close ${dateLabel}` : `Open ${dateLabel}`} onClick={() => setOpen((v) => !v)}>
          <ChevronDown className={cn("size-4 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none", open && "rotate-180")} strokeWidth={1.5} />
        </button>
      </div>

      {open ? (
        day.entries.length === 0 ? (
          <p className="border-t border-[#EEEEEE] px-4 py-3 text-caption-l text-grey-450">No one has written an entry for this day yet.</p>
        ) : (
          <ul className="divide-y divide-[#EEEEEE] border-t border-[#EEEEEE] bg-[#FCFCFC]">
            {day.entries.map((entry) => (
              <DiaryEntry
                key={entry.id}
                projectId={projectId}
                logDate={day.logDate}
                entry={entry}
                userId={userId}
                userProfession={userProfession}
                canVoidEntry={canVoidEntry}
                onEditLog={onEditHeader}
              />
            ))}
          </ul>
        )
      ) : null}
    </li>
  );
}

DiaryDay.displayName = "DiaryDay";
