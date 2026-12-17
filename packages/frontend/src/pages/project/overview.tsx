import type { CSSProperties } from "react";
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
import { useFeatureFlag, useFeatureFlagState } from "@/hooks/use-feature-flags";
import { useCanViewReporting, useReportingSnapshot } from "@/hooks/use-reporting-snapshot";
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
/** Position in the page's one entrance: each row follows the last by a shorter gap. */
const rise = (index: number) => ({ "--rise": index } as CSSProperties);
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

const TITLE = /^(mr|mrs|ms|miss|dr|engr|arc|qs|chief|prof|barr|pastor|alhaji|alhaja)\.?$/i;
/** "Mrs Ngozi Okoro" is greeted as "Mrs Okoro", the way people address each other on site. */
function greetingName(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length > 1 && TITLE.test(words[0]!)) return `${words[0]} ${words[words.length - 1]}`;
  return words[0] || "there";
}

export default function ProjectOverview() {
  const { project } = useProjectContext();
  const canViewReporting = useCanViewReporting(project.id);
  const { selectedStageId } = useStageScope();
  const { data: session } = useSession();
  const { data: updates = [] } = useProjectUpdates(project.id, selectedStageId);
  const { data: risks = [] } = useProjectRiskFactors(project.id);
  const snapshot = useReportingSnapshot(project.id);
  const siteAssistant = useFeatureFlag("collaboration.siteAssistant");
  const multiBuilding = useFeatureFlagState("projects.multiBuilding");
  const { data: buildings = [] } = useBuildings(
    project.id,
    multiBuilding.enabled && !multiBuilding.isLoading,
  );
  const realBuildings = buildings.filter((b) => b.kind === "real");

  const firstName = greetingName(session?.user?.name);
  const recent = updates.slice(0, RECENT_UPDATE_LIMIT);
  const finance = snapshot.data?.finance;

  const tour = useTour({
    tourKey: CONSTRUCTION_TOUR_KEY,
    steps: CONSTRUCTION_TOUR_STEPS,
    enabled: true,
  });

  const healthPoints = snapshot.data?.health.trendOldestFirst ?? [];

  return (
    <div className="w-full px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <OverviewGreeting firstName={firstName} />
        <ProjectRiskBadge projectId={project.id} />
      </div>

      {siteAssistant && MESSAGING_CHANNELS.map((channel) => (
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

      {/* The figures a PM opens the page for come first, then what needs a decision, then the supporting detail. */}
      <div className="overview-rise mt-6" style={rise(0)}>
        <OverviewKpis project={project} />
      </div>

      <div className="overview-rise mt-5.75 grid grid-cols-1 gap-5.75 lg:grid-cols-[minmax(0,474fr)_minmax(0,534fr)]" style={rise(1)}>
        <NeedsAttentionCard projectId={project.id} />
        <ProgrammeCard project={project} />
      </div>

      {canViewReporting ? (
        <div className="overview-rise mt-5.75" style={rise(2)}>
          <HealthSection projectId={project.id} />
        </div>
      ) : null}

      <FeatureGate flag="projects.weather">
        <div className="overview-rise mt-5.75" style={rise(3)}>
          <WeatherSection projectId={project.id} />
        </div>
      </FeatureGate>

      <div className="overview-rise mt-5.75 grid grid-cols-1 gap-5.75 lg:grid-cols-2" style={rise(3)}>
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
        <FieldActivityCard projectId={project.id} />
        {healthPoints.length >= 2 ? (
          <OverviewCard title="Health Trend">
            <div className="p-3.5">
              <HealthTrendChart points={healthPoints} compact />
            </div>
          </OverviewCard>
        ) : null}
        <RecentUpdatesPanel updates={recent} projectId={project.id} />
        <div id="risk-factors" className="scroll-mt-24">
          <RiskFactorsPanel projectId={project.id} risks={risks} />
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
