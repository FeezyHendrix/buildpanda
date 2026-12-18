import { useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { Spinner } from "@/components/atoms/spinner";
import { TableCell, TableRow } from "@/components/atoms/table";
import { WEATHER_LABEL, WeatherConditionIcon } from "@/components/molecules/weather-condition-icon";
import { useDownloadDailyReport } from "@/hooks/use-daily-logs";
import type { DailyLogDay } from "@/lib/project-types";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { DiaryEntry } from "./diary-entry";
import { DayActivities } from "./day-activities";

interface DiaryDayProps {
  projectId: string;
  day: DailyLogDay;
  userId: string | null;
  userProfession: string | null;
  canVoidEntry: boolean;
  canGenerateReport: boolean;
  /** May log hours and quantities against activities. */
  canLogWork: boolean;
  initiallyOpen: boolean;
  onEditHeader: () => void;
}

/** Date, weather, temperature, rain, crew, hours, entries, actions. */
export const COLUMN_COUNT = 8;
const DASH = <span className="text-grey-450">—</span>;

const ICON_BUTTON =
  "flex size-8 items-center justify-center text-grey-450 outline-none transition-colors hover:bg-[#F5F5F5] hover:text-black-500 focus-visible:ring-2 focus-visible:ring-gray-900/10";

/**
 * One day of the site diary, as a table row: its facts sit in aligned columns
 * so two weeks can be compared down the page, and the row opens to the entries
 * the team wrote.
 */
export function DiaryDay({ projectId, day, userId, userProfession, canVoidEntry, canGenerateReport, canLogWork, initiallyOpen, onEditHeader }: DiaryDayProps) {
  const [open, setOpen] = useState(initiallyOpen);
  const downloadReport = useDownloadDailyReport();
  const date = new Date(`${day.logDate}T00:00:00`);
  const dateLabel = date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const short = day.workersExpected > 0 && day.workersPresent < day.workersExpected;
  const entryCount = day.entries.filter((e) => !e.voided).length;

  const toggle = () => setOpen((v) => !v);

  return (
    <>
      <TableRow onClick={toggle} className={cn(day.voidedAt && "opacity-60", open && "bg-[#FCFCFC]")}>
        <TableCell className="whitespace-nowrap">
          {/* the button carries the keyboard and screen-reader path; the whole row is the mouse target */}
          <button
            type="button"
            aria-expanded={open}
            onClick={(event) => {
              event.stopPropagation();
              toggle();
            }}
            className="text-left text-caption-l font-semibold text-black-500 outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10"
          >
            {dateLabel}
          </button>
          {day.voidedAt ? <span className="ml-2 text-xs font-medium text-grey-450">Voided</span> : null}
        </TableCell>
        <TableCell className="whitespace-nowrap">
          {day.weatherCondition ? (
            <span className="flex items-center gap-2">
              <WeatherConditionIcon condition={day.weatherCondition} className="size-4 shrink-0 text-grey-450" />
              {WEATHER_LABEL[day.weatherCondition]}
            </span>
          ) : (
            <span className="text-grey-450">Not recorded</span>
          )}
        </TableCell>
        <TableCell align="right" className="tabular-nums">{day.temperatureC !== null ? `${Math.round(day.temperatureC)}°` : DASH}</TableCell>
        <TableCell align="right" className="tabular-nums">{day.precipitationMm ? `${day.precipitationMm} mm` : DASH}</TableCell>
        <TableCell align="right" className="whitespace-nowrap tabular-nums">
          {day.workersExpected > 0 || day.workersPresent > 0 ? (
            <>
              <span className={cn(short && "font-semibold")}>{day.workersPresent}</span>
              <span className="text-grey-450"> of {day.workersExpected}</span>
            </>
          ) : (
            DASH
          )}
        </TableCell>
        <TableCell align="right" className="tabular-nums">{day.totalHours > 0 ? day.totalHours : DASH}</TableCell>
        <TableCell align="right" className="tabular-nums">{entryCount}</TableCell>
        <TableCell align="right">
          <div className="flex items-center justify-end gap-1">
            {canGenerateReport ? (
              <button
                type="button"
                className={ICON_BUTTON}
                aria-label={`Download the report for ${dateLabel}`}
                title="Download the day's report"
                disabled={downloadReport.isPending}
                onClick={(event) => {
                  event.stopPropagation();
                  downloadReport.mutate({ projectId, logDate: day.logDate }, { onError: () => toast("Could not download report") });
                }}
              >
                {downloadReport.isPending ? <Spinner size="xs" /> : <Download className="size-4" strokeWidth={1.5} />}
              </button>
            ) : null}
            <ChevronDown
              aria-hidden
              className={cn("size-4 shrink-0 text-grey-450 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none", open && "rotate-180")}
              strokeWidth={1.5}
            />
          </div>
        </TableCell>
      </TableRow>

      {open ? (
        <tr className="border-b border-[#F0F0F0] bg-[#FCFCFC]">
          <td colSpan={COLUMN_COUNT} className="p-0">
            {day.entries.length === 0 ? (
              <p className="px-6 py-3 text-caption-l text-grey-450">No one has written an entry for this day yet.</p>
            ) : (
              <ul className="divide-y divide-[#EEEEEE]">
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
            )}
            <DayActivities projectId={projectId} day={day} canLog={canLogWork} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

DiaryDay.displayName = "DiaryDay";
