import { useState } from "react";
import { NotebookPen } from "lucide-react";
import { Spinner } from "@/components/atoms/spinner";
import { Table, TableBody, TableHead, TableHeaderCell } from "@/components/atoms/table";
import { AddDailyLogEntryDialog } from "@/components/molecules/add-daily-log-entry-dialog";
import { CreateButton } from "@/components/molecules/create-button";
import { EmptyState } from "@/components/molecules/empty-state";
import { MetricCard } from "@/components/molecules/metric-card";
import { NumberedPagination } from "@/components/molecules/numbered-pagination";
import { UpsertDailyLogDialog } from "@/components/molecules/upsert-daily-log-dialog";
import { useBuildingScope } from "@/contexts/building-scope-context";
import { useSetPageTitle } from "@/contexts/page-title-context";
import {
  useAddDailyLogEntry,
  useDailyLogCoverage,
  useProjectDailyDays,
  useProjectDailyLog,
  useUpsertDailyLog,
} from "@/hooks/use-daily-logs";
import { useProjectContext } from "@/layouts/project-layout";
import { canResourceAction } from "@/lib/project-types";
import { toast } from "@/lib/toast";
import { useSession } from "@/stores/auth";
import { DiaryDay } from "./daily-log/diary-day";
import { todayIso } from "./daily-log/diary-html";
import { ReportMenu } from "./daily-log/report-menu";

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
  const userId = session?.user?.id ?? null;
  const userProfession = (session?.user as { profession?: string } | undefined)?.profession ?? null;

  const { data: days = [], isPending } = useProjectDailyDays(project.id, undefined, selectedBuildingId);
  const { data: coverage } = useDailyLogCoverage(project.id, selectedBuildingId);
  const [headerDate, setHeaderDate] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState<string | null>(null);
  const upsert = useUpsertDailyLog();
  const addEntry = useAddDailyLogEntry();
  const headerDay = useProjectDailyLog(headerDate ? project.id : undefined, headerDate ?? undefined);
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
            <CreateButton size="lg" onClick={() => setEntryDate(today)}>
              Create new log
            </CreateButton>
          ) : null}
        </div>
      ) : null}

      {days.length === 0 ? (
        <EmptyState
          icon={<NotebookPen />}
          title="No logs yet"
          description="Each day the team records the weather, who was on site and what was done. The diary builds from those entries."
          action={canCreateEntry ? { label: "Create a log", onClick: () => setEntryDate(today) } : undefined}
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
                    initiallyOpen={index === 0 && currentPage === 1}
                    onEditHeader={() => setHeaderDate(day.logDate)}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
          <NumberedPagination page={currentPage} pageSize={PAGE_SIZE} total={days.length} noun="Days" onPageChange={setPage} />
        </>
      )}

      <UpsertDailyLogDialog
        open={headerDate !== null}
        onOpenChange={(next) => !next && setHeaderDate(null)}
        initial={headerDate ? (headerDay.data ?? null) : null}
        defaultDate={headerDate ?? today}
        projectId={project.id}
        isSubmitting={upsert.isPending}
        error={upsert.error ? (upsert.error as Error).message : null}
        onSubmit={(values) => upsert.mutate({ projectId: project.id, ...values }, { onSuccess: () => setHeaderDate(null) })}
      />
      <AddDailyLogEntryDialog
        open={entryDate !== null}
        onOpenChange={(next) => !next && setEntryDate(null)}
        logDate={entryDate ?? today}
        projectId={project.id}
        submitting={addEntry.isPending}
        error={addEntry.error ? (addEntry.error as Error).message : null}
        onSubmit={(bodyHtml, bodyText) => {
          if (!entryDate) return;
          addEntry.mutate(
            { projectId: project.id, logDate: entryDate, bodyHtml, bodyText },
            {
              onSuccess: () => {
                setEntryDate(null);
                toast("Your log was added", "success");
              },
              onError: () => toast("Could not add your log"),
            },
          );
        }}
      />
    </div>
  );
}
