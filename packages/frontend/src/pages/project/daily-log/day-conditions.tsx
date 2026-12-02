import { useState } from "react";
import { INPUT_CLASS } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import { WEATHER_LABEL, WeatherConditionIcon } from "@/components/molecules/weather-condition-icon";
import type { DailyLogDay, WeatherCondition } from "@/lib/project-types";
import { cn } from "@/lib/utils";

/** Form state for the facts of a day. Numbers stay as typed text until saved. */
export interface DayConditions {
  weatherCondition: WeatherCondition | null;
  temperatureC: string;
  precipitationMm: string;
  windKph: string;
  workersExpected: string;
  workersPresent: string;
  totalHours: string;
}

export const EMPTY_CONDITIONS: DayConditions = {
  weatherCondition: null,
  temperatureC: "",
  precipitationMm: "",
  windKph: "",
  workersExpected: "",
  workersPresent: "",
  totalHours: "",
};

const WEATHER_ORDER: WeatherCondition[] = ["Sunny", "Cloudy", "Rain", "Storm", "Fog", "ExtremeHeat"];
/** A shift longer than this per worker is almost always a typo. */
const MAX_HOURS_PER_WORKER = 12;

const text = (value: number | null | undefined, blankZero = false): string =>
  value === null || value === undefined || (blankZero && value === 0) ? "" : String(value);

export function conditionsFromDay(day: DailyLogDay): DayConditions {
  return {
    weatherCondition: day.weatherCondition,
    temperatureC: text(day.temperatureC),
    precipitationMm: text(day.precipitationMm),
    windKph: text(day.windKph),
    workersExpected: text(day.workersExpected, true),
    workersPresent: text(day.workersPresent, true),
    totalHours: text(day.totalHours, true),
  };
}

/** True once anything about the day has been recorded. */
export function hasConditions(day: DailyLogDay | undefined): boolean {
  return Boolean(day && (day.weatherCondition || day.workersExpected > 0 || day.workersPresent > 0 || day.totalHours > 0));
}

const numOrNull = (value: string): number | null => (value.trim() === "" || !Number.isFinite(Number(value)) ? null : Number(value));
const count = (value: string): number => Math.max(0, Number(value) || 0);

/** The values the save call takes. */
export function conditionsPayload(c: DayConditions) {
  return {
    weatherCondition: c.weatherCondition,
    temperatureC: numOrNull(c.temperatureC),
    precipitationMm: numOrNull(c.precipitationMm),
    windKph: numOrNull(c.windKph),
    workersExpected: count(c.workersExpected),
    workersPresent: count(c.workersPresent),
    totalHours: count(c.totalHours),
  };
}

/** "Rain, 27°, 12.5 mm · 9 of 14 on site · 54 hrs" */
export function describeConditions(day: DailyLogDay): string {
  const weather = [
    day.weatherCondition ? WEATHER_LABEL[day.weatherCondition] : null,
    day.temperatureC !== null ? `${Math.round(day.temperatureC)}°` : null,
    day.precipitationMm ? `${day.precipitationMm} mm` : null,
  ].filter(Boolean);
  return [
    weather.join(", "),
    day.workersExpected > 0 || day.workersPresent > 0 ? `${day.workersPresent} of ${day.workersExpected} on site` : null,
    day.totalHours > 0 ? `${day.totalHours} hrs` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function NumberField({ id, label, unit, value, onChange }: { id: string; label: string; unit?: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step="any"
          min={0}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(INPUT_CLASS, "tabular-nums", unit && "pr-12")}
        />
        {unit ? <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-grey-450">{unit}</span> : null}
      </div>
    </div>
  );
}

interface DayConditionsFieldsProps {
  value: DayConditions;
  onChange: (next: DayConditions) => void;
  /** Offered when the day is today and the site's live weather is known. */
  onUseLiveWeather?: () => void;
  /**
   * The weather came from the site's forecast, so it is shown as one line to
   * confirm and not as a form to fill. The weather is kept because a delay or
   * an extension of time claim rests on it; it should not cost any typing.
   */
  weatherFromForecast?: boolean;
}

/** The facts of a day: the weather, who was on site, and the hours worked. */
export function DayConditionsFields({ value, onChange, onUseLiveWeather, weatherFromForecast = false }: DayConditionsFieldsProps) {
  const [editingWeather, setEditingWeather] = useState(false);
  const weatherAsLine = weatherFromForecast && !editingWeather && value.weatherCondition !== null;
  const set = <K extends keyof DayConditions>(key: K) => (next: DayConditions[K]) => onChange({ ...value, [key]: next });
  const present = count(value.workersPresent);
  const hours = count(value.totalHours);
  // A warning, never a block: night shifts and double shifts are real.
  const hoursImplausible = present > 0 && hours > present * MAX_HOURS_PER_WORKER;

  return (
    <div className="flex flex-col gap-4">
      {weatherAsLine ? (
        <div className="flex items-center justify-between gap-3 border border-[#EBEBEB] bg-[#FAFAFA] px-3 py-2.5">
          <p className="flex min-w-0 items-center gap-2 text-caption-l text-black-500">
            <WeatherConditionIcon condition={value.weatherCondition!} className="size-4 shrink-0 text-grey-450" />
            <span className="truncate">
              {[WEATHER_LABEL[value.weatherCondition!], value.temperatureC ? `${Math.round(Number(value.temperatureC))}°` : null, Number(value.precipitationMm) > 0 ? `${value.precipitationMm} mm rain` : "no rain"].filter(Boolean).join(", ")}
              <span className="text-grey-450"> · from the site forecast</span>
            </span>
          </p>
          <button type="button" onClick={() => setEditingWeather(true)} className="shrink-0 text-xs font-semibold text-black-500 underline-offset-2 hover:underline">
            Change
          </button>
        </div>
      ) : (
        <>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <Label>Weather</Label>
            {onUseLiveWeather ? (
              <button type="button" onClick={onUseLiveWeather} className="text-xs font-semibold text-black-500 underline-offset-2 hover:underline">
                Use live weather
              </button>
            ) : null}
          </div>
          <div role="radiogroup" aria-label="Weather" className="grid grid-cols-3 gap-2">
            {WEATHER_ORDER.map((condition) => {
              const selected = value.weatherCondition === condition;
              return (
                <button
                  key={condition}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => set("weatherCondition")(selected ? null : condition)}
                  className={cn(
                    "flex h-10 items-center gap-2 border px-3 text-caption-l outline-none transition-[background-color,border-color,scale] active:scale-[0.98]",
                    "focus-visible:ring-2 focus-visible:ring-gray-900/10",
                    selected ? "border-[#004DE7] bg-[#F0F4FF] font-semibold text-black-500" : "border-[#EBEBEB] bg-white text-black-500 hover:bg-[#F9FAFB]",
                  )}
                >
                  <WeatherConditionIcon condition={condition} className={cn("size-4 shrink-0", selected ? "text-[#004DE7]" : "text-grey-450")} />
                  <span className="truncate">{WEATHER_LABEL[condition]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <NumberField id="log-temp" label="Temperature" unit="°C" value={value.temperatureC} onChange={set("temperatureC")} />
          <NumberField id="log-rain" label="Rain" unit="mm" value={value.precipitationMm} onChange={set("precipitationMm")} />
          <NumberField id="log-wind" label="Wind" unit="km/h" value={value.windKph} onChange={set("windKph")} />
        </div>
        </>
      )}

      <div className="grid grid-cols-3 gap-3">
        <NumberField id="log-expected" label="Crew expected" value={value.workersExpected} onChange={set("workersExpected")} />
        <NumberField id="log-present" label="Crew on site" value={value.workersPresent} onChange={set("workersPresent")} />
        <NumberField id="log-hours" label="Hours worked" unit="hrs" value={value.totalHours} onChange={set("totalHours")} />
      </div>

      {hoursImplausible ? (
        <p role="status" className="bg-warning-50 px-3 py-2 text-xs text-warning-700">
          {hours} hours across {present} {present === 1 ? "person" : "people"} is more than {MAX_HOURS_PER_WORKER} hours each. Save it if that is right.
        </p>
      ) : null}
    </div>
  );
}

DayConditionsFields.displayName = "DayConditionsFields";
