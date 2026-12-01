import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Spinner } from "@/components/atoms/spinner";
import { useReportingSnapshot } from "@/hooks/use-reporting-snapshot";
import type { AiSuggestion } from "@/hooks/use-panda-ai";
import { cn } from "@/lib/utils";
import { OverviewCard } from "./overview-card";

/** The design shows four recommendations; more than that is a to-do list, not a dashboard. */
const SUGGESTION_LIMIT = 4;
const GAUGE_SIZE = 132;
const GAUGE_STROKE = 6;
const PRIORITY_RANK: Record<AiSuggestion["priority"], number> = { high: 3, medium: 2, low: 1 };

const PRIORITY_DOT: Record<AiSuggestion["priority"], string> = {
  high: "bg-[#C4554D]",
  medium: "bg-[#D99A2B]",
  low: "bg-[#A3A3A3]",
};

function healthColor(score: number | null): string {
  if (score === null) return "#D0D5DD";
  if (score >= 80) return "#4FAE7B";
  if (score >= 50) return "#D99A2B";
  return "#C4554D";
}

function suggestionLink(projectId: string, category: string): string {
  switch (category) {
    case "Budget":
      return `/project/${projectId}/budget`;
    case "Finance":
      return `/project/${projectId}/finances`;
    case "Schedule":
      return `/project/${projectId}/schedules/stages`;
    default:
      return `/project/${projectId}/panda-ai`;
  }
}

function formatSuggestionTitle(title: string): string {
  return title.replace("1 inspection need action", "1 inspection needs action");
}

function HealthGauge({ score }: { score: number | null }) {
  const radius = (GAUGE_SIZE - GAUGE_STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = score === null ? 0 : Math.max(0, Math.min(100, score));
  const color = healthColor(score);
  // The arc starts empty and draws to the score once, so the eye lands on the figure.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="relative" style={{ width: GAUGE_SIZE, height: GAUGE_SIZE }} role="img" aria-label={`Health score ${score ?? "not yet available"} out of 100`}>
      <svg width={GAUGE_SIZE} height={GAUGE_SIZE} className="-rotate-90">
        <circle cx={GAUGE_SIZE / 2} cy={GAUGE_SIZE / 2} r={radius} fill="white" stroke="#F0F0F0" strokeWidth={GAUGE_STROKE} />
        <circle
          cx={GAUGE_SIZE / 2}
          cy={GAUGE_SIZE / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={GAUGE_STROKE}
          strokeDasharray={`${((drawn ? pct : 0) / 100) * circumference} ${circumference}`}
          className="transition-[stroke-dasharray] duration-700 ease-[cubic-bezier(0.23,1,0.32,1)]"
        />
      </svg>
      {/* the arc carries the colour; the figure stays in ink so a low score is read, not shouted */}
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-[28px] font-semibold leading-none tabular-nums text-black-500">{score ?? "--"}</span>
        <span className="ml-0.5 self-end pb-[52px] text-xs font-medium text-grey-450">/100</span>
      </div>
    </div>
  );
}

function SuggestionRow({ suggestion, projectId }: { suggestion: AiSuggestion; projectId: string }) {
  return (
    <li className="border-b border-[#EEEEEE] last:border-b-0">
      <Link
        to={suggestionLink(projectId, suggestion.category)}
        className="group flex items-center gap-3 px-3.5 py-2 hover:bg-[#FAFAFA]"
      >
        <span className={cn("size-1.75 shrink-0 rounded-full", PRIORITY_DOT[suggestion.priority])} />
        <span className="min-w-0">
          <span className="block truncate text-sm leading-[20px] text-[#1E1E1E] group-hover:text-primary">
            {formatSuggestionTitle(suggestion.title)}
          </span>
          <span className="block text-xs text-grey-450">{suggestion.category}</span>
        </span>
      </Link>
    </li>
  );
}

function PanelMessage({ children }: { children: string }) {
  return <p className="rounded-none bg-white px-4 py-6 text-sm text-[#737373]">{children}</p>;
}

/** Health score gauge and the Panda AI recommendations that explain it. */
export function HealthSection({ projectId, className }: { projectId: string; className?: string }) {
  const { data, isPending, isError } = useReportingSnapshot(projectId);
  const health = data?.health;
  const isEmpty = health ? health.score === null && health.suggestions.length === 0 : false;
  const suggestions = health
    ? [...health.suggestions].sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]).slice(0, SUGGESTION_LIMIT)
    : [];

  return (
    <section
      aria-label="Project health"
      className={cn("grid grid-cols-1 gap-5.75 lg:grid-cols-[minmax(0,281fr)_minmax(0,727fr)]", className)}
    >
      <OverviewCard title="Health Score">
        <div className="flex flex-1 items-center justify-center py-6">
          {isPending ? <Spinner size="md" /> : <HealthGauge score={health?.score ?? null} />}
        </div>
      </OverviewCard>

      <OverviewCard title="Recommended Actions">
        <div className="flex flex-1 flex-col">
          {isPending ? (
            <div className="flex flex-1 items-center justify-center">
              <Spinner size="md" />
            </div>
          ) : isError || !health ? (
            <PanelMessage>Reporting temporarily unavailable</PanelMessage>
          ) : isEmpty ? (
            <PanelMessage>Panda AI will analyse this project shortly.</PanelMessage>
          ) : suggestions.length === 0 ? (
            <PanelMessage>No urgent priorities right now.</PanelMessage>
          ) : (
            <ul>
              {suggestions.map((suggestion) => (
                <SuggestionRow key={`${suggestion.category}:${suggestion.title}`} suggestion={suggestion} projectId={projectId} />
              ))}
            </ul>
          )}
        </div>
      </OverviewCard>
    </section>
  );
}

HealthSection.displayName = "HealthSection";
