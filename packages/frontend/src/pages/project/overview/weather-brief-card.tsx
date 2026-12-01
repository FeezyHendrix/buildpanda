import { Badge } from "@/components/atoms/badge";
import { Spinner } from "@/components/atoms/spinner";
import { EmptyState } from "@/components/molecules/empty-state";
import type { WeatherAnalysis } from "@/hooks/use-weather";
import { cn } from "@/lib/utils";
import { OverviewCard, SectionEyebrow } from "./overview-card";

const NO_WORK = "No work scheduled";

const RISK_TONE: Record<NonNullable<WeatherAnalysis["riskLevel"]>, "success" | "warning" | "danger"> = {
  low: "success",
  medium: "warning",
  high: "danger",
};

function ImpactBox({ title, text }: { title: string; text: string | null }) {
  return (
    <div className="min-w-0 border border-[#EEEEEE] px-3.5 pb-3 pt-3">
      <p className="text-sm leading-[20px] text-[#1E1E1E]">{title}</p>
      <p className={cn("mt-[2px] text-[12px] leading-[16px]", text ? "text-[#737373]" : "text-[#A3A3A3]")}>{text ?? NO_WORK}</p>
    </div>
  );
}

function Recommendations({ items }: { items: string[] }) {
  return (
    <div className="mt-4">
      <SectionEyebrow>Recommended actions</SectionEyebrow>
      <ol className="mt-1">
        {items.map((rec, idx) => (
          <li key={rec} className="flex gap-2.5 border-b border-[#EEEEEE] py-2 text-caption-l last:border-b-0">
            <span className="w-4 shrink-0 tabular-nums text-grey-450">{idx + 1}.</span>
            <p className="text-black-500">{rec}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function WeatherBriefCard({ analysis, isLoading }: { analysis: WeatherAnalysis | undefined; isLoading: boolean }) {
  const risk = analysis?.riskLevel;
  return (
    <OverviewCard
      title="Weather Brief"
      aria-label="Panda AI weather brief"
      action={
        risk ? (
          <Badge tone={RISK_TONE[risk]} size="sm">
            {risk.charAt(0).toUpperCase() + risk.slice(1)} risk
          </Badge>
        ) : undefined
      }
    >
      <div className="flex-1 p-3.5">
        {analysis?.available && (analysis.headline || analysis.impact) ? (
          <div className="mb-4">
            {analysis.headline ? <h4 className="text-body-s font-semibold text-black-500 text-balance">{analysis.headline}</h4> : null}
            {analysis.impact ? <p className="mt-0.5 text-caption-l text-grey-450 text-pretty">{analysis.impact}</p> : null}
          </div>
        ) : null}
        {isLoading ? (
          <div className="flex min-h-[200px] items-center justify-center">
            <Spinner size="sm" />
          </div>
        ) : analysis?.available ? (
          <>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <ImpactBox title="Schedule Impact" text={analysis.scheduleImpact} />
              <ImpactBox title="Cost Impact" text={analysis.costImpact} />
            </div>
            {analysis.recommendations.length > 0 ? <Recommendations items={analysis.recommendations} /> : null}
          </>
        ) : (
          <EmptyState
            title="No weather-affected activities today"
            description="Weather analysis is unavailable right now."
            variant="inline"
          />
        )}
      </div>
    </OverviewCard>
  );
}

WeatherBriefCard.displayName = "WeatherBriefCard";
