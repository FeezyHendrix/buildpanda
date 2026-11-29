import { createContext, useContext } from "react";
import type { LengthUnit, TakeoffAudience } from "@/api/takeoffs";

/**
 * How one take-off speaks: the surveyor's words and metres, or plain words and
 * the unit the person works in. Outside a provider the workspace keeps its
 * surveyor defaults, so nothing changes for a take-off with no profile.
 */
export interface MeasureProfile {
  /** True for people who do not work in bills of quantities. */
  plain: boolean;
  lengthUnit: LengthUnit;
}

const SURVEYOR: MeasureProfile = { plain: false, lengthUnit: "m" };

const MeasureProfileContext = createContext<MeasureProfile>(SURVEYOR);

export const MeasureProfileProvider = MeasureProfileContext.Provider;

export function useMeasureProfile(): MeasureProfile {
  return useContext(MeasureProfileContext);
}

export function profileFor(audience: TakeoffAudience | undefined, lengthUnit: LengthUnit | undefined): MeasureProfile {
  return audience ? { plain: audience !== "surveyor", lengthUnit: lengthUnit ?? "m" } : SURVEYOR;
}

const trim = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ""));

/**
 * A stored quantity as the person reads it. Lengths are stored in metres and
 * shown in millimetres when the take-off asks for them; areas, volumes and
 * counts keep their unit. Display only: nothing stored changes.
 */
export function displayMeasure(qty: number | null, unit: string | null, lengthUnit: LengthUnit): string {
  if (qty === null) return "—";
  if (unit === "m" && lengthUnit === "mm") return `${Math.round(qty * 1000).toLocaleString("en")} mm`;
  const label = unit === "m2" ? "m²" : unit === "m3" ? "m³" : (unit ?? "");
  return `${trim(qty)} ${label}`.trim();
}
