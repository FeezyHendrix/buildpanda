import { useEffect, useState } from "react";
import { NotebookPen } from "lucide-react";
import { Spinner } from "@/components/atoms/spinner";
import { Table, TableBody, TableHead, TableHeaderCell } from "@/components/atoms/table";
import { CreateButton } from "@/components/molecules/create-button";
import { EmptyState } from "@/components/molecules/empty-state";
import { MetricCard } from "@/components/molecules/metric-card";
import { NumberedPagination } from "@/components/molecules/numbered-pagination";
import { useBuildingScope } from "@/contexts/building-scope-context";
import { useSetPageTitle } from "@/contexts/page-title-context";
import { useDailyLogCoverage, useDailyLogFollowUps, useProjectDailyDays } from "@/hooks/use-daily-logs";
import { useProjectContext } from "@/layouts/project-layout";
import { canResourceAction } from "@/lib/project-types";
import { useSession } from "@/stores/auth";
import { DiaryDay } from "./daily-log/diary-day";
import { todayIso } from "./daily-log/diary-html";
import { prefillText, useFollowUpPrefill, usePendingFollowUps } from "@/hooks/use-follow-ups";
import { LogDayDrawer } from "./daily-log/log-day-drawer";
import { ReportMenu } from "./daily-log/report-menu";
import { NeedsAttention } from "./daily-log/needs-attention";

/** Two working weeks to a page. */
const PAGE_SIZE = 10;

/**
 * The site diary: one row per day, newest first. Each day carries its weather,
 * crew and hours, and opens to the entries the team wrote. Days and entries are
 * voided, never deleted, so the diary stands as a record.
 */
export default function ProjectDailyLog() {
  useSetPageTitle("Daily Log", "Everyone on the team logs what they did each day. The report covers the whole day.");

  const { project, access } = useProjectContext();
  const { selectedBuildingId } = useBuildingScope();
  const { data: session } = useSession();
  const canCreateEntry = Boolean(access && canResourceAction(access, "dailyLog", "create"));
  const canVoidEntry = Boolean(access && canResourceAction(access, "dailyLog", "void"));
  const canGenerateReport = Boolean(access && canResourceAction(access, "dailyLog", "report"));
  const canManageSchedule = Boolean(access && canResourceAction(access, "schedule", "manage"));
  // the activity picker reads the programme, so logging work needs both
  const canLogWork = canCreateEntry && Boolean(access && canResourceAction(access, "schedule", "view"));
  const userId = session?.user?.id ?? null;
  const userProfession = (session?.user as { profession?: string } | undefined)?.profession ?? null;

  const { data: days = [], isPending } = useProjectDailyDays(project.id, undefined, selectedBuildingId);
  const { data: coverage } = useDailyLogCoverage(project.id, selectedBuildingId);
  // the day the "Log a day" drawer is open on; null when it is closed
  const [logDate, setLogDate] = useState<string | null>(null);
  const followUps = useDailyLogFollowUps();
  const pendingFollowUps = usePendingFollowUps(project.id);
  // "60 people showed up": the head count belongs on the day, so the same drawer opens on it
  const { prefill: crewPrefill, clear: clearCrewPrefill } = useFollowUpPrefill("crew");
  useEffect(() => {
    if (crewPrefill) setLogDate(crewPrefill.logDate);
  }, [crewPrefill]);
  const today = todayIso();
  const [page, setPage] = useState(1);
  const currentPage = Math.min(page, Math.max(1, Math.ceil(days.length / PAGE_SIZE)));
  const visibleDays = days.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const live = days.filter((d) => !d.voidedAt);
  const crewDays = live.filter((d) => d.workersPresent > 0);
  const averageCrew = crewDays.length > 0 ? Math.round(crewDays.reduce((sum, d) => sum + d.workersPresent, 0) / crewDays.length) : null;
  const totalHours = live.reduce((sum, d) => sum + d.totalHours, 0);

  if (isPending) {
    return (
      <div className="flex justify-center py-24">
        <Spinner size="md" />
      </div>
    );
  }

  return (
    <div className="w-full px-4 pb-24 pt-6 lg:px-8">
      {canGenerateReport || canCreateEntry ? (
        <div className="mb-6 flex flex-wrap items-center justify-end gap-2">
          {canGenerateReport && days.length > 0 ? <ReportMenu projectId={project.id} today={today} /> : null}
          {canCreateEntry ? (
            <CreateButton size="lg" onClick={() => setLogDate(today)}>
              Log a day
            </CreateButton>
          ) : null}
        </div>
      ) : null}

      {days.length === 0 ? (
        <EmptyState
          icon={<NotebookPen />}
          title="No logs yet"
          description="Each day the team records the weather, who was on site and what was done. The diary builds from those entries."
          action={canCreateEntry ? { label: "Log a day", onClick: () => setLogDate(today) } : undefined}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Days Logged"
              value={coverage ? `${coverage.daysLogged} of ${coverage.workingDays}` : live.length}
              helperText={coverage ? "Working days since work started" : "Days with a log"}
            />
            <MetricCard
              label="Days Missed"
              value={coverage ? coverage.daysMissed : "—"}
              helperText={coverage && coverage.daysMissed === 0 ? "Every working day is logged" : "Working days with no log"}
            />
            <MetricCard label="Average Crew" value={averageCrew ?? "—"} helperText="On site per logged day" />
            <MetricCard label="Hours Logged" value={totalHours.toLocaleString()} helperText="Across all logged days" />
          </div>

          <NeedsAttention projectId={project.id} userId={userId} canManageLog={canVoidEntry} canManageSchedule={canManageSchedule} />

          <div className="mt-6 border-[0.5px] border-border bg-white">
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>Date</TableHeaderCell>
                  <TableHeaderCell>Weather</TableHeaderCell>
                  <TableHeaderCell align="right">Temp</TableHeaderCell>
                  <TableHeaderCell align="right">Rain</TableHeaderCell>
                  <TableHeaderCell align="right">Crew on site</TableHeaderCell>
                  <TableHeaderCell align="right">Hours</TableHeaderCell>
                  <TableHeaderCell align="right">Entries</TableHeaderCell>
                  <TableHeaderCell align="right">
                    <span className="sr-only">Report and details</span>
                  </TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {visibleDays.map((day, index) => (
                  <DiaryDay
                    key={day.logDate}
                    projectId={project.id}
                    day={day}
                    userId={userId}
                    userProfession={userProfession}
                    canVoidEntry={canVoidEntry}
                    canGenerateReport={canGenerateReport}
                    canLogWork={canLogWork}
                    initiallyOpen={index === 0 && currentPage === 1}
                    onEditHeader={() => setLogDate(day.logDate)}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
          <NumberedPagination page={currentPage} pageSize={PAGE_SIZE} total={days.length} noun="Days" onPageChange={setPage} />
        </>
      )}

      <LogDayDrawer
        open={logDate !== null}
        onOpenChange={(next) => {
          if (next) return;
          setLogDate(null);
          clearCrewPrefill();
        }}
        projectId={project.id}
        today={today}
        date={logDate ?? today}
        days={days}
        missedDates={coverage?.missedDates}
        // a failed or empty look-up shows nothing: the log is saved either way
        onEntrySaved={(entry) =>
          followUps.mutate(
            { projectId: project.id, logDate: entry.logDate, entryId: entry.id },
            { onSuccess: (suggestions) => pendingFollowUps.set({ logDate: entry.logDate, suggestions }) },
          )
        }
        workersPresent={logDate === crewPrefill?.logDate ? prefillText(crewPrefill, "workersPresent") : undefined}
      />
    </div>
  );
}
