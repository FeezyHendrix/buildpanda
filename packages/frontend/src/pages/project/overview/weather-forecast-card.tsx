import { Cloud, CloudFog, CloudLightning, CloudRain, Sun, ThermometerSun, type LucideIcon } from "lucide-react";
import { Spinner } from "@/components/atoms/spinner";
import type { WeatherForecast, WeatherForecastDay } from "@/hooks/use-weather";
import type { WeatherCondition } from "@/lib/project-types";
import { cn } from "@/lib/utils";
import { OverviewCard } from "./overview-card";

/** Today plus the six days after it. */
const FORECAST_DAYS = 7;

const CONDITION_ICON: Record<WeatherCondition, LucideIcon> = {
  Sunny: Sun,
  Cloudy: Cloud,
  Rain: CloudRain,
  Storm: CloudLightning,
  Fog: CloudFog,
  ExtremeHeat: ThermometerSun,
};

function ConditionIcon({ condition, className }: { condition: WeatherCondition; className?: string }) {
  const Icon = CONDITION_ICON[condition];
  return <Icon className={className} strokeWidth={1.5} aria-hidden />;
}

function dayLabel(date: string, index: number): string {
  if (index === 0) return "Today";
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-US", { weekday: "short" });
}

function ForecastRow({ day, index }: { day: WeatherForecastDay; index: number }) {
  const isToday = index === 0;
  return (
    <li
      className={cn(
        "flex h-9 items-center justify-between border-b border-[#EEEEEE] px-1 text-caption-l text-[#1E1E1E] last:border-b-0",
        isToday && "font-semibold",
      )}
    >
      <span className="flex items-center gap-2.5">
        <ConditionIcon condition={day.condition} className="size-4 shrink-0 text-grey-450" />
        {dayLabel(day.date, index)}
      </span>
      <span className="flex items-center gap-2 text-[12px] font-normal tabular-nums text-[#737373]">
        {day.precipitationMm > 0 ? <span>{day.precipitationMm}mm</span> : null}
        <span>{Math.round(day.temperatureMaxC)}°</span>
        <span>{Math.round(day.temperatureMinC)}°</span>
      </span>
    </li>
  );
}

export function WeatherForecastCard({ forecast, isLoading }: { forecast: WeatherForecast | undefined; isLoading: boolean }) {
  const current = forecast?.current;
  const days = forecast?.forecast.slice(0, FORECAST_DAYS) ?? [];

  return (
    <OverviewCard title="Weather" aria-label={forecast?.locationName ? `Weather in ${forecast.locationName}` : undefined}>
      {current ? (
        <div className="flex items-start justify-between gap-3 px-3.5 pb-4.25 pt-2.75">
          <div>
            <p className="text-h6 font-semibold tabular-nums text-[#1E1E1E]">
              {Math.round(current.temperatureC)}°
            </p>
            <p className="mt-[3px] flex gap-3.5 text-[12px] leading-[16px] text-[#737373]">
              <span>
                Wind <span className="font-medium text-[#1E1E1E]">{current.windKph} km/h</span>
              </span>
              <span>
                Rain <span className="font-medium text-[#1E1E1E]">{current.precipitationMm} mm</span>
              </span>
            </p>
          </div>
          <ConditionIcon condition={current.condition} className="size-7 shrink-0 text-grey-450" />
        </div>
      ) : null}
      {isLoading ? (
        <div className="flex min-h-[260px] items-center justify-center">
          <Spinner size="sm" />
        </div>
      ) : (
        <ul className="px-2.75">
          {days.map((day, index) => (
            <ForecastRow key={day.date} day={day} index={index} />
          ))}
        </ul>
      )}
    </OverviewCard>
  );
}

WeatherForecastCard.displayName = "WeatherForecastCard";
