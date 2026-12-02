import type { LengthUnit, TakeoffAudience } from "@/api/takeoffs";

/** The three kinds of work a take-off is opened for, in the person's own words. */
export const TAKEOFF_AUDIENCE_META: Record<TakeoffAudience, { label: string; hint: string; short: string }> = {
  interiors: {
    label: "Interiors and joinery",
    hint: "Cabinets, wardrobes, worktops and finishes. Sizes show in millimetres.",
    short: "Interiors",
  },
  trade: {
    label: "A trade or a small job",
    hint: "Areas, lengths and counts for one job, ready to price.",
    short: "Trade",
  },
  surveyor: {
    label: "A full bill of quantities",
    hint: "Standard sections and codes, rate cards and a full audit trail.",
    short: "Full bill",
  },
};

/** Order in the picker: the simplest job first. */
export const TAKEOFF_AUDIENCE_ORDER: readonly TakeoffAudience[] = ["interiors", "trade", "surveyor"];

export const LENGTH_UNIT_LABEL: Record<LengthUnit, string> = { m: "Metres", mm: "Millimetres" };
