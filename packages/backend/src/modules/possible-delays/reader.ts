import { z } from "zod";
import { chatJsonValidated, type LlmMessage } from "../../lib/llm.ts";
import { isPandaAiConfigured } from "../panda-ai/engine.ts";
import { quotedFromEntry } from "../activity-progress/rules.ts";
import type { DelayActivity, DelayReading, DelayReasonOption } from "./types.ts";

const MAX_ACTIVITIES = 400;

const DAY_WORDS = /\b(?:all|whole|full|entire)\s+day\b|\bno work (?:today|all day|at all)\b|\b(?:\d+(?:\.\d+)?|a|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:working\s+)?days?\b/i;

/** Days lost count only when the quoted words state days; the model rounds "stopped at 2pm" up to a day otherwise. */
export function statedDaysLost(daysLost: number | null | undefined, evidence: string): number | null {
  if (typeof daysLost !== "number" || daysLost < 1 || !DAY_WORDS.test(evidence)) return null;
  return Math.min(365, Math.floor(daysLost));
}
const MAX_READINGS = 6;

const schema = z.object({
  delays: z.array(
    z.object({
      activityId: z.string(),
      reasonCode: z.string(),
      summary: z.string(),
      evidence: z.string(),
      daysLost: z.number().nullable().optional(),
    }),
  ),
});

const SYSTEM = [
  "You are Panda AI reading one daily site log entry on a construction project, looking for DELAYS: work on the programme that was stopped, slowed or could not start on this day.",
  "You get the entry, the project's activities and the list of delay reasons.",
  "Report a delay only when the entry says something held work up that day: weather stopped work, materials did not arrive, plant broke down, no power or water, not enough labour, waiting for a drawing, an instruction, an inspection or a payment, the client changed something, no access to the area, an accident or a stop order.",
  "Not a delay: work that went ahead, a plan for later, a risk that has not happened, a slow start that the entry says was caught up.",
  "For each delay return:",
  "activityId: the activity that was held up, an id from the list, never one you make up. When the entry names no activity and the cause stopped the whole site, pick the activities the entry says were being worked on; if you cannot tell which, leave the delay out.",
  "reasonCode: the best matching code from the reasons list.",
  "summary: one short line in plain words, such as 'Rain stopped blockwork on the first floor'.",
  "evidence: the exact words from the entry that show the delay, copied character for character. When daysLost is set, the evidence must include the words that state the days.",
  "daysLost: whole working days lost, only when the entry states a number of days ('lost two days') or that no work happened all day (1). Part of a day ('all afternoon', 'stood down at 1pm', 'two hours') is null: a manager measures it.",
  "Respond ONLY with JSON: {\"delays\": [...]}; {\"delays\": []} when nothing held work up.",
].join("\n");

/**
 * Panda AI's reading of delays in one diary entry. Each must quote the entry,
 * name a real activity and a real reason; anything else is dropped as invented.
 * These are suggestions: a manager decides whether they become delay records.
 */
export async function readEntryDelays(
  entryText: string,
  logDate: string,
  activities: DelayActivity[],
  reasons: DelayReasonOption[],
): Promise<DelayReading[]> {
  if (!isPandaAiConfigured() || !entryText.trim() || activities.length === 0 || reasons.length === 0) return [];
  const list = activities.slice(0, MAX_ACTIVITIES).map((a) => ({ id: a.id, name: a.name, phase: a.phaseName }));
  const messages: LlmMessage[] = [
    { role: "system", content: SYSTEM },
    { role: "user", content: JSON.stringify({ date: logDate, entry: entryText, activities: list, reasons }) },
  ];
  const result = await chatJsonValidated(messages, schema);
  const knownActivities = new Set(list.map((a) => a.id));
  const knownReasons = new Set(reasons.map((r) => r.code));
  const seen = new Set<string>();
  return (result?.data.delays ?? [])
    .flatMap((d) => {
      if (!knownActivities.has(d.activityId) || !knownReasons.has(d.reasonCode) || seen.has(d.activityId)) return [];
      if (!d.summary.trim() || !quotedFromEntry(d.evidence, entryText)) return [];
      seen.add(d.activityId);
      return [{ activityId: d.activityId, reasonCode: d.reasonCode, summary: d.summary.trim().slice(0, 300), evidence: d.evidence.trim().slice(0, 500), daysLost: statedDaysLost(d.daysLost, d.evidence) }];
    })
    .slice(0, MAX_READINGS);
}
