import { useBuildingPhases, useCreateBuildingPhase, useRenameBuildingPhase } from "@/hooks/use-building-phases";
import { toast } from "@/lib/toast";
import { AddStageDrawer } from "./build-stages/add-stage-drawer";
import { StageRow } from "./build-stages/stage-row";
import { PhaseStatusBadge } from "./build-stages/stage-presentation";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/atoms/button";

import { PlusIcon } from "@/components/atoms/project-nav-icons";
import { useProjectContext } from "@/layouts/project-layout";
import { useSetPageTitle } from "@/contexts/page-title-context";
import { useParams } from "react-router-dom";
import { useCreateStage, useDeleteStage, useReorderStages, useProjectProgress, useStages, useUpdateStage } from "@/hooks/use-stages";
import { cn } from "@/lib/utils";
import { canResourceAction } from "@/lib/project-types";
import { ListFilterBar } from "@/components/molecules/list-filter-bar";

import { MetricCard, type MetricCardProps } from "@/components/molecules/metric-card";
import type { ProjectProgress } from "@/api/progress";

import { ProgressBar } from "@/components";
import { ReactSVG } from "react-svg";
import { icons2 } from "@/assets/icons2/icon2";

const points = (n: number) => `${Math.abs(n)} pt${Math.abs(n) === 1 ? "" : "s"}`;
const BASIS_LABEL: Record<ProjectProgress["basis"], string> = {
  value: "Weighted by stage value",
  duration: "Weighted by planned duration",
  count: "Every stage counted equally",
};

/** The one line under the progress figure: the month's movement, else the plan, else how it is weighted. */
function progressLine(progress: ProjectProgress | undefined): Pick<MetricCardProps, "trend" | "helperText"> {
  if (!progress) return {};
  if (progress.stageCount === 0) return { helperText: "No stages yet" };
  const change = progress.changeSinceLastMonth;
  if (change !== null && change !== 0) {
    return { trend: { label: `${points(change)} vs last month`, direction: change > 0 ? "up" : "down", tone: change > 0 ? "positive" : "negative" } };
  }
  if (change === 0) return { helperText: "No change since last month" };
  const variance = progress.varianceFromPlan;
  if (variance !== null) return { helperText: variance === 0 ? "On plan" : `${points(variance)} ${variance > 0 ? "ahead of" : "behind"} plan` };
  return { helperText: BASIS_LABEL[progress.basis] };
}

type BuildStageFilter = "all" | "completed" | "in-progress" | "not-started";

const FILTER_TABS: { value: BuildStageFilter; label: string }[] = [
  { value: "all", label: "All Stages" },
  { value: "completed", label: "Completed" },
  { value: "in-progress", label: "In Progress" },
  { value: "not-started", label: "Not Started" },
];

export default function ProjectStages() {
  useSetPageTitle(
    "Build Stages",
    "Break the build into stages and track progress all the way to handover.",
  );

  const { project, access } = useProjectContext();
  const canManage = Boolean(
    access && canResourceAction(access, "stages", "manage"),
  );
  const { buildingId } = useParams<{ buildingId?: string }>();
  const { data: stages = [] } = useStages(project.id, buildingId);
  const createStage = useCreateStage();
  const updateStage = useUpdateStage();
  const deleteStage = useDeleteStage();
  const reorderStages = useReorderStages();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<BuildStageFilter>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [inlineEditPhase, setInlineEditPhase] = useState<string | null>(null);
  const [inlinePhaseValue, setInlinePhaseValue] = useState("");

  const { data: phases = [] } = useBuildingPhases(project.id, buildingId);
  const createPhase = useCreateBuildingPhase(), renamePhase = useRenameBuildingPhase();

  const complete = stages.filter((s) => s.status === "Done").length;
  const inProgress = stages.filter((s) => s.status === "InProgress").length;
  const { data: progress } = useProjectProgress(project.id, buildingId);

  // Search + filter
  const filtered = useMemo(() => {
    let out = stages;
    if (filter === "completed") out = out.filter((s) => s.status === "Done");
    else if (filter === "in-progress")
      out = out.filter((s) => s.status === "InProgress");
    else if (filter === "not-started")
      out = out.filter((s) => s.status === "Pending");
    if (search) {
      const q = search.toLowerCase();
      out = out.filter((s) => s.name.toLowerCase().includes(q));
    }
    return out;
  }, [stages, filter, search]);

  const grouped = useMemo(() => phases.map((phase) => ({ ...phase, stages: filtered.filter((stage) => stage.buildingPhaseId === phase.id), progress: phase.progressPercent, count: phase.stageCount })), [phases, filtered]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const firstPhase = phases[0]?.id;
  useEffect(() => { setExpanded(new Set(firstPhase ? [firstPhase] : [])); }, [project.id, buildingId, firstPhase]);

  function togglePhase(name: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  async function handleCreatePhase(name: string) { return createPhase.mutateAsync({ projectId: project.id, buildingId, name }); }
  function startInlinePhaseEdit(id: string, name: string) { setInlineEditPhase(id); setInlinePhaseValue(name); }
  function commitInlinePhaseEdit(id: string) {
    const name = inlinePhaseValue.trim();
    if (name && name !== phases.find((phase) => phase.id === id)?.name) renamePhase.mutate({ projectId: project.id, phaseId: id, name }, { onError: (error) => toast(error.message, "error") });
    setInlineEditPhase(null);
  }

  function move(phaseId: string, index: number, dir: -1 | 1): void {
    const phaseStages = stages.filter((stage) => stage.buildingPhaseId === phaseId);
    const target = index + dir;
    if (target < 0 || target >= phaseStages.length) return;
    const next = [...phaseStages];
    const cur = next[index];
    const swap = next[target];
    if (!cur || !swap) return;
    next[index] = swap;
    next[target] = cur;
    reorderStages.mutate({
      projectId: project.id,
      buildingPhaseId: phaseId, buildingId: buildingId ?? undefined,
      stageIds: next.map((s) => s.id),
    });
  }

  return (
    <div className="w-full px-4 lg:px-8 py-6">
      {/* Header with Add Stage at top */}
      {canManage && (
        <div className="mb-6 flex justify-end">
          <Button
            variant="primary"
            size="lg"
            onClick={() => setCreateOpen(true)}
            className="gap-1.5"
          >
            <PlusIcon className="size-6" />
            Add Stage
          </Button>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Construction Progress"
          value={progress ? `${progress.percent}%` : "—"}
          {...progressLine(progress)}
        />
        <MetricCard
          label="Total Stages"
          value={stages.length}
          helperText="Across all phases"
        />
        <MetricCard
          label="In Progress"
          value={inProgress}
          helperText="Active stages"
        />
        <MetricCard
          label="Completed"
          value={complete}
          helperText="Finished stages"
        />
      </div>

      <ListFilterBar
        search={search}
        onSearchChange={setSearch}
        searchLabel="Search stages"
        items={FILTER_TABS}
        value={filter}
        onChange={setFilter}
        filterLabel="Filter stages"
      />

      {/* Phases */}
      <div className="mt-6 flex flex-col border-[0.5px] border-border bg-white">
        {grouped.map((phase) => {
          const isOpen = expanded.has(phase.id);
          const isInlineEditing = inlineEditPhase === phase.id;
          return (
            <div
              key={phase.id}
              className="border-b-[0.5px] border-border last:border-b-0"
            >
              {/* Phase header — mirrors table colgroup: w-8 | 18%×5 | w-8 */}
              {isInlineEditing ? (
                // Editing collapses the row to just the name input — count,
                // status, progress and the edit action hide until committed
                // (Enter/blur) or cancelled (Escape), matching the Figma.
                <div className="flex min-w-0 items-center py-3 pl-4 pr-2">
                  <div className="w-8 shrink-0" aria-hidden />
                  <input
                    autoFocus
                    value={inlinePhaseValue}
                    onChange={(e) => setInlinePhaseValue(e.target.value)}
                    onBlur={() => commitInlinePhaseEdit(phase.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter")
                        commitInlinePhaseEdit(phase.id);
                      if (e.key === "Escape") setInlineEditPhase(null);
                    }}
                    aria-label={`Rename ${phase.name}`}
                    className="h-9 w-[280px] max-w-full border border-[#EBEBEB] bg-white px-3 text-sm font-semibold text-[#111827] outline-none focus:border-[#111827]"
                  />
                </div>
              ) : (
                <div className="flex min-w-0 items-center py-3 pl-4 pr-2">
                  {/* col 1: chevron (w-8) */}
                  <button
                    type="button"
                    onClick={() => togglePhase(phase.id)}
                    className="flex w-8 shrink-0 items-center justify-center text-[#6B7280] hover:text-[#111827]"
                    aria-label={isOpen ? "Collapse" : "Expand"}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={cn(
                        "transition-transform",
                        isOpen && "rotate-180",
                      )}
                    >
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>

                  {/* col 2: name (18%) */}
                  <div className="w-[18%] min-w-0 pr-3">
                    <span className="block truncate text-sm font-semibold text-[#111827]">
                      {phase.name}
                    </span>
                  </div>

                  {/* col 3: stages count (18%) */}
                  <div className="w-[18%] pr-3">
                    <span className="text-xs text-[#9CA3AF]">
                      {phase.count} stages
                    </span>
                  </div>

                  {/* col 4: status (18%) */}
                  <div className="w-[18%] pr-3">
                    <PhaseStatusBadge status={phase.status} />
                  </div>

                  {/* cols 5+6: progress fills remaining space */}
                  <div className="flex flex-1 items-center gap-1 pr-3">
                    <ProgressBar
                      value={phase.progress}
                      className="h-1.75 flex-1"
                    />
                    <span className="w-9 shrink-0 text-right text-xs font-medium text-[#111827] tabular-nums">
                      {phase.progress}%
                    </span>
                  </div>

                  {/* col 7: edit action — pinned to right edge */}
                  <button
                    type="button"
                    onClick={() => startInlinePhaseEdit(phase.id, phase.name)}
                    className="flex w-8 shrink-0 items-center justify-center text-[#9CA3AF] hover:text-[#111827]"
                    aria-label={`Edit ${phase.name}`}
                  >
                    <ReactSVG src={icons2.editTwo} className="[&_svg]:size-4" />
                  </button>
                </div>
              )}

              {/* Stage table */}
              {isOpen && (
                <div
                  className={`border-t-[0.5px] border-border bg-[#FAFAFA] px-4 py-4 ${!isOpen && "!border-t-0"}`}
                >
                  {phase.stages.length === 0 ? (
                    <div className="border border-dashed border-[#E5E7EB] bg-white px-4 py-6 text-center text-sm text-[#9CA3AF]">
                      No stages in this phase yet.
                    </div>
                  ) : (
                    <div className="overflow-hidden bg-white">
                      <table className="w-full min-w-[680px] table-fixed text-left border-[0.5px] border-border">
                        <colgroup>
                          <col className="w-8" />
                          <col className="w-[18%]" />
                          <col className="w-[18%]" />
                          <col className="w-[18%]" />
                          <col className="w-[18%]" />
                          <col className="w-[18%]" />
                          <col className="w-8" />
                        </colgroup>
                        <thead className="bg-gray-50">
                          <tr className="border-b-[0.5px] border-border text-caption-m text-[#606060] font-semibold">
                            <th className="px-2 py-3" />
                            <th className="px-3 py-3 text-caption-l font-semibold text-[#606060]">
                              Build Stages
                            </th>
                            <th className="px-3 py-3 text-caption-l font-semibold text-[#606060]">
                              Status
                            </th>
                            <th className="px-3 py-3 text-caption-l font-semibold text-[#606060]">
                              Start date
                            </th>
                            <th className="px-3 py-3 text-caption-l font-semibold text-[#606060]">
                              End date
                            </th>
                            <th className="px-3 py-3 text-caption-l font-semibold text-[#606060]">
                              Progress
                            </th>
                            <th className="px-2 py-3" />
                          </tr>
                        </thead>
                        <tbody className="divide-y-[0.5px] divide-border bg-white">
                          {phase.stages.map((stage) => {
                            const originalIndex = stages.filter((item) => item.buildingPhaseId === phase.id).indexOf(stage);
                            return (
                              <StageRow
                                key={stage.id}
                                stage={stage}
                                phases={phases}
                                index={originalIndex}
                                total={stages.filter((item) => item.buildingPhaseId === phase.id).length}
                                canManage={canManage}
                                onMove={(index, direction) => move(phase.id, index, direction)}
                                onUpdate={(values) =>
                                  updateStage.mutate({
                                    projectId: project.id,
                                    stageId: stage.id,
                                    ...values,
                                  })
                                }
                                onDelete={() =>
                                  deleteStage.mutate({
                                    projectId: project.id,
                                    stageId: stage.id,
                                  })
                                }
                              />
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Stage Drawer - handles Add Building Phase inline via Go Back */}
      <AddStageDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        phases={phases}
        onCreatePhase={handleCreatePhase}
        onSubmit={(values) => {
          createStage.mutate(
            { projectId: project.id, buildingId, ...values },
            { onSuccess: () => setCreateOpen(false) },
          );
        }}
        isSubmitting={createStage.isPending}
        error={createStage.error?.message ?? createPhase.error?.message ?? null}
      />

      {/* Inline edit for Build Stage is handled inside StageRow via UpsertStageDialog */}
    </div>
  );
}

