export const PRECON_STEPS = [
  { key: "measure", label: "Measure", hint: "Panda AI reads the drawings" },
  { key: "review", label: "Review", hint: "Verify every line" },
  { key: "programme", label: "Programme", hint: "Sequence the work, verify durations" },
  { key: "output", label: "Output", hint: "Export or apply to the proposal" },
] as const;
export type PreconStepKey = (typeof PRECON_STEPS)[number]["key"];
export interface PreconStep {
  key: PreconStepKey;
  label: string;
  hint: string;
}

// A hand take-off has no review step: the person drawing the line is its
// verifier, so measuring and reviewing are the same act on the sheet.
export const MANUAL_PRECON_STEPS: readonly PreconStep[] = [
  { key: "measure", label: "Measure (draw)", hint: "Draw every line on the sheets" },
  { key: "programme", label: "Programme", hint: "Sequence the work, verify durations" },
  { key: "output", label: "Output", hint: "Export or apply to the proposal" },
];

/** The same steps for someone who measures to order or to quote, not to bill. */
export const PLAIN_STEP_COPY: Partial<Record<PreconStepKey, { label: string; hint: string }>> = {
  measure: { label: "Measure", hint: "Draw what you need on the drawing" },
  review: { label: "Review", hint: "Go through what Panda AI measured" },
  programme: { label: "Programme", hint: "Put the work in order, with durations" },
  output: { label: "Results", hint: "Export or share what you measured" },
};
