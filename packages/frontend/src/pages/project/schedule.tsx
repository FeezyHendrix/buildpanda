import { SplitButton } from "@/components/molecules/split-button";
import { useCallback, useMemo, useState } from "react";
import { Download, Upload } from "lucide-react";
import { Badge } from "@/components/atoms/badge";
import { Spinner } from "@/components/atoms/spinner";
import { CalendarIcon } from "@/components/atoms/project-nav-icons";
import { EmptyState } from "@/components/molecules/empty-state";
import { useSetPageTitle } from "@/contexts/page-title-context";
import { ImportProgrammeDialog } from "@/components/molecules/import-programme-dialog";
import { useProjectContext } from "@/layouts/project-layout";
import { useProjectActivities } from "@/hooks/use-activities";
import { useKeyDates } from "@/hooks/use-key-dates";
import { useStages } from "@/hooks/use-stages";
import { useBuildingScope } from "@/contexts/building-scope-context";
import { activitiesApi } from "@/api/activities";
import { errorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { useNavigate } from "react-router-dom";
import { useProgrammeEditor } from "./use-programme-editor";
import { useProgrammeSchedule, useReschedule } from "@/hooks/use-programme-schedule";
import { useProjectDailyLogs } from "@/hooks/use-daily-logs";
import { useProjectFinances } from "@/hooks/use-finances";
import { useReportingSnapshot } from "@/hooks/use-reporting-snapshot";
import { formatCurrency } from "@/lib/formatters";
import { canResourceAction } from "@/lib/project-types";
import { useFeatureFlag } from "@/hooks/use-feature-flags";
import { useMediaQuery } from "@/hooks/use-media-query";

import { buildReport } from "./schedule/schedule-utils";
import { ScheduleAddRow, type AddRowTarget } from "./schedule/schedule-add-row";
import { ScheduleChart } from "./schedule/schedule-chart";
import { buildScheduleRows, DEFAULT_CALENDAR, isActivityRow } from "./schedule/schedule-gantt-data";
import { ScheduleReportPanel } from "./schedule/schedule-report-panel";
import { programmePreview } from "./schedule/schedule-engine";
import { taskStory } from "./schedule/schedule-reason";
import { SchedulePhoneList } from "./schedule/schedule-phone-list";

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function ProjectSchedule() {
  useSetPageTitle("Programme of work", "The project's activities on a timeline, scheduled from their links: the critical path, float, baseline and delays.");
  const navigate = useNavigate();
  const { project, access } = useProjectContext();
  const { selectedBuildingId } = useBuildingScope();
  const canViewStages = Boolean(access && canResourceAction(access, "stages", "view"));
  const canViewKeyDates = Boolean(access && canResourceAction(access, "key-dates", "view"));

  const { data: activities = [], isPending } = useProjectActivities(project.id, selectedBuildingId);
  const { data: stages = [], isPending: isStagesPending } = useStages(canViewStages ? project.id : undefined, selectedBuildingId);
  const { data: keyDates = [], isPending: isKeyDatesPending } = useKeyDates(canViewKeyDates ? project.id : undefined, selectedBuildingId);
  const canViewLogs = Boolean(access && canResourceAction(access, "dailyLog", "view"));
  const { data: dailyLogs = [] } = useProjectDailyLogs(canViewLogs ? project.id : undefined);
  const { data: finances } = useProjectFinances(project.id);
  // The completion position is the project's, not the chart's — same source as the overview.
  const { data: snapshot } = useReportingSnapshot(project.id);
  const milestones = finances?.milestones ?? [];
  const [importOpen, setImportOpen] = useState(false);
  const canEdit = Boolean(access && canResourceAction(access, "schedule", "manage"));
  const isProgrammeImportEnabled = useFeatureFlag("ai.programmeImport");
  const [addRow, setAddRow] = useState<AddRowTarget | null>(null);
  const { data: schedule } = useProgrammeSchedule(project.id);
  const reschedule = useReschedule(project.id);

  const { rows, delays, criticalCount, keyDatesOnActivities } = useMemo(
    () => buildScheduleRows(activities, schedule, project.timeline, stages, keyDates),
    [activities, schedule, project.timeline, stages, keyDates],
  );
  const editor = useProgrammeEditor(project.id, activities, rows, canEdit);
  const calendar = schedule?.calendar ?? DEFAULT_CALENDAR;
  const preview = useMemo(() => programmePreview(activities, calendar), [activities, calendar]);
  const storyFor = useCallback(
    (id: string) => {
      const activity = activities.find((a) => a.id === id);
      if (!activity) return null;
      const byId = new Map(activities.map((a) => [a.id, a]));
      const task = schedule?.tasks.find((t) => t.id === id);
      return { name: activity.name, story: taskStory(activity, { byId, task, keyDates: keyDatesOnActivities.get(id) ?? [], calendar }) };
    },
    [activities, schedule, keyDatesOnActivities, calendar],
  );
  const isPhone = useMediaQuery("(max-width: 639px)");
  const openActivity = (id: string) => {
    if (isActivityRow(id)) navigate(`/project/${project.id}/schedules/activities/${id}`);
  };

  function addTask(selected: string | null): void {
    if (selected?.startsWith("stage:")) setAddRow({ target: selected.slice("stage:".length), mode: "child" });
    else if (selected && isActivityRow(selected)) setAddRow({ target: selected, mode: "sibling" });
    else setAddRow({});
  }

  function runReschedule(): void {
    reschedule.mutate(undefined, {
      onSuccess: ({ moved }) => toast(moved === 0 ? "Every activity already follows its links." : `Rescheduled: ${moved} ${moved === 1 ? "activity" : "activities"} moved.`, "success"),
      onError: (error) => toast(errorMessage(error, "Could not reschedule the programme.")),
    });
  }

  const report = useMemo(
    () =>
      buildReport(
        activities,
        milestones.reduce((sum, milestone) => sum + milestone.amount, 0),
        milestones.length,
        dailyLogs.length,
      ),
    [activities, dailyLogs.length, milestones],
  );

  const [exporting, setExporting] = useState(false);
  // Export Programme is a real file from the server (docs/programme-of-work-backend.md §1).
  async function downloadReport(format: "xlsx" | "xml" | "pdf" = "xlsx"): Promise<void> {
    setExporting(true);
    try {
      const blob = await activitiesApi.exportProgramme(project.id, format, selectedBuildingId ?? undefined);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${project.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-programme.${format}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast(errorMessage(error, "Could not export the programme"), "error");
    } finally {
      setExporting(false);
    }
  }

  const loggedToday = useMemo(
    () => dailyLogs.filter((log) => !log.voidedAt && log.logDate.slice(0, 10) === todayKey()).length,
    [dailyLogs],
  );

  const isSchedulePending = isPending || (canViewStages && isStagesPending) || (canViewKeyDates && isKeyDatesPending);
  const hasSchedule = rows.length > 0;

  return (
    <div className="h-full w-full overflow-y-auto px-4 pb-8 pt-6 lg:pl-8 lg:pr-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {criticalCount > 0 && (
            <Badge tone="danger" size="md">
              Critical path: {criticalCount} {criticalCount === 1 ? "activity drives" : "activities drive"} the finish
            </Badge>
          )}
          {schedule?.projectFinish ? (
            <Badge tone="neutral" size="md">
              Programme finish: {new Date(`${schedule.projectFinish}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}
            </Badge>
          ) : null}
          {delays.total > 0 && (
            <>
              <Badge tone={delays.open > 0 ? "danger" : "neutral"} size="md" dot>
                {delays.open} open delay{delays.open === 1 ? "" : "s"}
              </Badge>
              <Badge tone="warning" size="md">
                {formatCurrency(delays.cost, project.currency, { compact: true })} delay cost
              </Badge>
            </>
          )}
        </div>
        <SplitButton
          size="md"
          className="ml-auto"
          label="Export Programme"
          icon={<Download className="size-4.5" strokeWidth={1.5} />}
          onClick={() => void downloadReport()}
          loading={exporting}
          menuLabel="More programme actions"
          items={
            canEdit && isProgrammeImportEnabled
              ? [
                  {
                    label: "Import programme",
                    description: "Bring in a Microsoft Project or Excel programme of works.",
                    icon: <Upload />,
                    onSelect: () => setImportOpen(true),
                  },
                ]
              : []
          }
        />
      </div>

      {isSchedulePending ? (
        <div className="flex items-center justify-center p-16">
          <Spinner size="md" />
        </div>
      ) : !hasSchedule ? (
        <div className="flex items-center justify-center p-6">
          <EmptyState
            icon={<CalendarIcon />}
            title="No scheduled activities yet"
            description="Create milestone work items from Site activity, or import a Microsoft Project (.mpp/.xml) or Excel programme of works to populate the chart."
            action={
              canEdit && isProgrammeImportEnabled
                ? { label: "Import programme of works", onClick: () => setImportOpen(true) }
                : undefined
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-6">
            {isPhone ? (
              <SchedulePhoneList rows={rows} whyFor={(id) => storyFor(id)?.story.why ?? null} onOpen={openActivity} today={todayKey()} />
            ) : (
              <ScheduleChart
                rows={editor.rows}
                schedule={schedule}
                canEdit={canEdit}
                editor={editor}
                reschedule={{ run: runReschedule, pending: reschedule.isPending }}
                preview={preview}
                storyFor={storyFor}
                onAddTask={addTask}
                onOpen={openActivity}
              />
            )}
          </div>
          <div className="mt-6">
            <ScheduleReportPanel
              report={report}
              loggedToday={snapshot?.schedule.dailyLogsToday ?? loggedToday}
              workItems={snapshot?.schedule.workItems}
              timelineShiftStatus={snapshot?.schedule.timelineShiftStatus}
              timelineShiftDays={snapshot?.schedule.timelineShiftDays ?? null}
              contractEndDate={snapshot?.schedule.revisedCompletionDate ?? snapshot?.schedule.completionDate ?? null}
              programmeFinish={schedule?.projectFinish ?? null}
              calendar={calendar}
            />
          </div>
        </>
      )}
      {canEdit && (
        <ScheduleAddRow projectId={project.id} phases={project.timeline} activities={activities} target={addRow} onClose={() => setAddRow(null)} />
      )}
      <ImportProgrammeDialog open={importOpen} onOpenChange={setImportOpen} projectId={project.id} />
    </div>
  );
}
