import { Cloud, CloudFog, CloudLightning, CloudRain, Sun, ThermometerSun, type LucideIcon } from "lucide-react";
import type { WeatherCondition } from "@/lib/project-types";

const ICONS: Record<WeatherCondition, LucideIcon> = {
  Sunny: Sun,
  Cloudy: Cloud,
  Rain: CloudRain,
  Storm: CloudLightning,
  Fog: CloudFog,
  ExtremeHeat: ThermometerSun,
};

export const WEATHER_LABEL: Record<WeatherCondition, string> = {
  Sunny: "Sunny",
  Cloudy: "Cloudy",
  Rain: "Rain",
  Storm: "Storm",
  Fog: "Fog",
  ExtremeHeat: "Extreme heat",
};

/** The one drawn icon per weather condition, for the forecast and the site diary. */
export function WeatherConditionIcon({ condition, className }: { condition: WeatherCondition; className?: string }) {
  const Icon = ICONS[condition];
  return <Icon className={className} strokeWidth={1.5} aria-hidden />;
}

WeatherConditionIcon.displayName = "WeatherConditionIcon";
