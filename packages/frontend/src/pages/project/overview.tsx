import { MessagingConnectionCard } from "@/components/molecules/messaging-connection-card";
import { MESSAGING_CHANNELS } from "@/lib/messaging-connection";
import { ProjectSetupChecklist } from "@/components/molecules/project-setup-checklist";
import { Link } from "react-router-dom";
import { ProgressBar } from "@/components/atoms/progress-bar";
import { TourGuide } from "@/components/molecules/tour-guide";
import { useProjectContext } from "@/layouts/project-layout";
import { useStageScope } from "@/contexts/stage-scope-context";
import { useProjectUpdates } from "@/hooks/use-updates";
import { useBuildings } from "@/hooks/use-buildings";
import { useFeatureFlagState } from "@/hooks/use-feature-flags";
import { useReportingSnapshot } from "@/hooks/use-reporting-snapshot";
import { useTour } from "@/hooks/use-tour";
import { CONSTRUCTION_TOUR_KEY, CONSTRUCTION_TOUR_STEPS } from "@/lib/tour-steps";
import { useProjectRiskFactors } from "@/hooks/use-risks";
import { ProjectRiskBadge } from "./overview/project-risk-badge";

import { HealthTrendChart } from "@/components/organisms/charts/health-trend-chart";
import { CashFlowSCurve } from "@/components/organisms/charts/cash-flow-s-curve";
import { BudgetVsActualBar } from "@/components/organisms/charts/budget-vs-actual-bar";
import { useSession } from "@/stores/auth";
import { RecentUpdatesPanel } from "./overview/recent-updates-panel";
import { RiskFactorsPanel } from "./overview/risk-factors-panel";
import { OverviewKpis } from "./overview/overview-kpis";
import { NeedsAttentionCard } from "./overview/needs-attention-card";
import { ProgrammeCard } from "./overview/programme-card";
import { FieldActivityCard } from "./overview/field-activity-card";
import { HealthSection } from "./overview/health-section";
import { CardHeaderLink, OverviewCard } from "./overview/overview-card";
import { BuildingStatusBadge } from "./buildings/building-status-badge";
import { OverviewGreeting } from "./overview/overview-greeting";
import { WeatherSection } from "./overview/weather-section";
import { FeatureGate } from "@/components/atoms/feature-gate";
import type { Building } from "@/api/buildings";

const RECENT_UPDATE_LIMIT = 2;
const PANEL_CLASS = "rounded-[16px] flex flex-col h-full py-0 px-0";
const EMPTY_CATEGORIES: never[] = [];
const EMPTY_POINTS: never[] = [];

/** One building in the overview's Buildings card: name, status, and the same weighted progress its stages page shows. */
function BuildingRow({ building, projectId }: { building: Building; projectId: string }) {
  return (
    <li className="flex items-center gap-4 px-3.5 py-3">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Link
          to={`/project/${projectId}/buildings/${building.id}/stages`}
          className="truncate text-caption-l font-semibold text-black-500 hover:text-[#004DE7] hover:underline"
        >
          {building.name}
        </Link>
        {building.code ? <span className="shrink-0 text-xs font-medium text-grey-450">{building.code}</span> : null}
      </div>
      <BuildingStatusBadge status={building.status} />
      <div className="flex w-40 shrink-0 items-center gap-3 max-sm:w-24">
        <ProgressBar value={building.progressPercent} className="h-1.5 flex-1" aria-label={`${building.name} progress`} />
        <span className="w-9 text-right text-xs font-semibold tabular-nums text-black-500">{building.progressPercent}%</span>
      </div>
    </li>
  );
}

export default function ProjectOverview() {
  const { project } = useProjectContext();
  const { selectedStageId } = useStageScope();
  const { data: session } = useSession();
  const { data: updates = [] } = useProjectUpdates(project.id, selectedStageId);
  const { data: risks = [] } = useProjectRiskFactors(project.id);
  const snapshot = useReportingSnapshot(project.id);
  const multiBuilding = useFeatureFlagState("projects.multiBuilding");
  const { data: buildings = [] } = useBuildings(
    project.id,
    multiBuilding.enabled && !multiBuilding.isLoading,
  );
  const realBuildings = buildings.filter((b) => b.kind === "real");

  const firstName = (session?.user?.name ?? "").trim().split(" ")[0] || "there";
  const recent = updates.slice(0, RECENT_UPDATE_LIMIT);
  const finance = snapshot.data?.finance;

  const tour = useTour({
    tourKey: CONSTRUCTION_TOUR_KEY,
    steps: CONSTRUCTION_TOUR_STEPS,
    enabled: true,
  });

  const healthPoints = snapshot.data?.health.trendOldestFirst ?? [];

  return (
    <div className="w-full px-4 pb-8 pt-6.75 sm:px-10 lg:px-9.25">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <OverviewGreeting firstName={firstName} />
        <ProjectRiskBadge projectId={project.id} />
      </div>

      {MESSAGING_CHANNELS.map((channel) => (
        <MessagingConnectionCard key={`${project.id}:${channel.id}`} projectId={project.id} projectName={project.name} channel={channel} />
      ))}

      {realBuildings.length > 1 ? (
        <OverviewCard
          title="Buildings"
          className="mt-8"
          action={<CardHeaderLink to={`/project/${project.id}/buildings`}>View All</CardHeaderLink>}
        >
          <ul className="divide-y divide-[#EEEEEE]">
            {realBuildings.map((b) => (
              <BuildingRow key={b.id} building={b} projectId={project.id} />
            ))}
          </ul>
        </OverviewCard>
      ) : null}

      <ProjectSetupChecklist />

      <HealthSection projectId={project.id} className="mt-5.5" />
      <OverviewKpis project={project} className="mt-8.75" />

      <div className="mt-8.75 grid grid-cols-1 gap-5.75 lg:grid-cols-[minmax(0,474fr)_minmax(0,534fr)]">
        <NeedsAttentionCard projectId={project.id} />
        <ProgrammeCard project={project} />
      </div>

      <FeatureGate flag="projects.weather">
        <WeatherSection projectId={project.id} className="mt-8.75" />
      </FeatureGate>

      {/* Not in the new overview design, kept so nothing the page offered is lost. */}
      <div className="mt-8.75 grid grid-cols-1 gap-5.75 lg:grid-cols-2">
        <CashFlowSCurve
          points={finance?.cashFlow.points ?? EMPTY_POINTS}
          programmeCurve={snapshot.data?.schedule.programmeCostCurve}
          currency={project.currency}
          isLoading={snapshot.isPending}
        />
        <BudgetVsActualBar
          categories={finance?.budget.categories ?? EMPTY_CATEGORIES}
          currency={project.currency}
          isLoading={snapshot.isPending}
        />
        <FieldActivityCard projectId={project.id} className={PANEL_CLASS} />
        {healthPoints.length >= 2 ? (
          <OverviewCard title="Health Trend">
            <div className="p-3.5">
              <HealthTrendChart points={healthPoints} compact />
            </div>
          </OverviewCard>
        ) : null}
        <RecentUpdatesPanel updates={recent} projectId={project.id} className={PANEL_CLASS} />
        <div id="risk-factors" className="scroll-mt-24">
          <RiskFactorsPanel projectId={project.id} risks={risks} className={PANEL_CLASS} />
        </div>
      </div>

      <TourGuide
        active={tour.active}
        step={tour.step}
        index={tour.index}
        total={tour.total}
        onNext={tour.next}
        onBack={tour.back}
        onSkip={tour.skip}
      />
    </div>
  );
}
