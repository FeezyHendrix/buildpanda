import { z } from "zod";
import { chatJsonValidated, type LlmMessage } from "../../lib/llm.ts";
import { isPandaAiConfigured } from "../panda-ai/engine.ts";
import { quotedFromEntry } from "./rules.ts";
import type { ProgressActivity, ProgressReading } from "./types.ts";

const MAX_ACTIVITIES = 400;

const readingSchema = z.object({
  readings: z.array(
    z.object({
      activityId: z.string(),
      percentComplete: z.number().nullable().optional(),
      quantityDone: z.number().nullable().optional(),
      evidence: z.string(),
    }),
  ),
});

const SYSTEM = [
  "You are Panda AI reading one daily site log entry on a construction project.",
  "You get the entry and the project's activities. Report only the activities the entry says something about.",
  "For each, return:",
  "activityId: an id from the list, never one you make up.",
  "percentComplete: the activity's TOTAL completion after this day, 0 to 100, only when the entry states it or makes it plain ('about 60% done', 'half way', 'completed', 'finished', 'handed over' is 100). Otherwise null.",
  "quantityDone: the quantity put in place on this day, in the activity's unit, when the entry states one ('laid 20 m2 of blockwork', 'cast 12 m3'). Otherwise null.",
  "evidence: the exact words from the entry that support the reading, copied character for character.",
  "A plan, a delay or a problem is not progress. Respond ONLY with JSON: {\"readings\": [...]}; {\"readings\": []} when the entry reports no progress.",
].join("\n");

/**
 * Panda AI's reading of one diary entry. Each reading must quote the entry and
 * name a real activity; anything else is dropped as invented.
 */
export async function readEntryProgress(entryText: string, logDate: string, activities: ProgressActivity[]): Promise<ProgressReading[]> {
  if (!isPandaAiConfigured() || !entryText.trim() || activities.length === 0) return [];
  const list = activities.slice(0, MAX_ACTIVITIES).map((a) => ({
    id: a.id,
    name: a.name,
    phase: a.phaseName,
    unit: a.quantityUnit,
    plannedQuantity: a.plannedQuantity,
    currentPercent: a.percentComplete,
  }));
  const messages: LlmMessage[] = [
    { role: "system", content: SYSTEM },
    { role: "user", content: JSON.stringify({ date: logDate, entry: entryText, activities: list }) },
  ];
  const result = await chatJsonValidated(messages, readingSchema);
  const known = new Set(list.map((a) => a.id));
  return (result?.data.readings ?? []).flatMap((r) => {
    if (!known.has(r.activityId) || !quotedFromEntry(r.evidence, entryText)) return [];
    const percent = typeof r.percentComplete === "number" ? r.percentComplete : null;
    const quantity = typeof r.quantityDone === "number" && r.quantityDone >= 0 ? r.quantityDone : null;
    if (percent === null && quantity === null) return [];
    return [{ activityId: r.activityId, percentComplete: percent, quantityDone: quantity, evidence: r.evidence.trim().slice(0, 500) }];
  });
}
