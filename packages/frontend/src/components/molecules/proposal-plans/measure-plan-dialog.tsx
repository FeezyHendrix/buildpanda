import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { FormDialog } from "@/components/molecules/form-dialog";
import type { TakeoffKind, TakeoffMode, TakeoffScope, TakeoffScopeKind } from "@/api/precon";
import {
  DEFAULT_MEASURE_SCOPES,
  FINISHES_ELEMENTS,
  MEASURABLE_PLAN,
  PDF_PLAN,
  PICTURE_PLAN,
  SCOPES_FOR_PROFILE,
  TAKEOFF_SCOPE_META,
  TAKEOFF_SECTIONS,
} from "@/lib/precon-meta";
import { cn } from "@/lib/utils";

export interface MeasurablePlan {
  id: string;
  fileName: string;
}

export interface ExistingTakeoff {
  title: string;
  revision: number;
  scope: TakeoffScope;
  takeoffKind?: TakeoffKind;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plans: MeasurablePlan[];
  submitting: boolean;
  error: string | null;
  onConfirm: (scope: TakeoffScope, mode: TakeoffMode) => void;
  // decides which scopes are offered; a labour-only job adds the materials schedule
  jobProfile?: string | null;
  /** Current take-offs already on the chosen drawings, so re-measuring is explained. */
  existing?: ExistingTakeoff[];
  /** Who measures when the dialog opens; the person can switch inside it. */
  initialMode?: TakeoffMode;
  /** WS-M3B: re-measuring on a newer revision starts from the scope of the take-off it replaces. */
  initialScope?: TakeoffScope;
  /** For people who do not work in bills of quantities: measuring by hand asks nothing about scope. */
  plainLanguage?: boolean;
}

const MODE_OPTIONS: { value: TakeoffMode; label: string; hint: string }[] = [
  { value: "ai", label: "Panda AI", hint: "Reads the drawing and drafts every line for review." },
  { value: "manual", label: "By hand", hint: "Opens the sheets for you to draw each line." },
];

const SUBMIT_LABEL: Record<TakeoffMode, string> = { ai: "Start measuring", manual: "Open the sheets" };

/** One choice in a group: a radio mark, a name and one line of help, as a row. */
function OptionRow({ title, hint, selected, onSelect }: { title: string; hint: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex w-full items-start gap-3 px-3 py-2.5 text-left outline-none transition-colors",
        "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40",
        selected ? "bg-primary-50" : "bg-white hover:bg-grey-50",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
          selected ? "border-primary-500 bg-primary-500" : "border-grey-300 bg-white",
        )}
      >
        {selected ? <span className="size-1.5 rounded-full bg-white" /> : null}
      </span>
      <span className="min-w-0">
        <span className="block text-caption-l font-semibold text-ink">{title}</span>
        <span className="block text-pretty text-caption-m text-ink-muted">{hint}</span>
      </span>
    </button>
  );
}
OptionRow.displayName = "OptionRow";

/** A named group of choices in one bordered list, so both questions in the dialog look the same. */
function OptionGroup({ label, columns = false, children }: { label: string; columns?: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-caption-l font-semibold text-ink">{label}</p>
      <div
        role="radiogroup"
        aria-label={label}
        className={cn(
          "border border-line",
          columns ? "grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0" : "flex flex-col divide-y divide-line",
        )}
      >
        {children}
      </div>
    </div>
  );
}
OptionGroup.displayName = "OptionGroup";

function ModePicker({ value, onChange }: { value: TakeoffMode; onChange: (mode: TakeoffMode) => void }) {
  return (
    <OptionGroup label="Who measures" columns>
      {MODE_OPTIONS.map((option) => (
        <OptionRow
          key={option.value}
          title={option.label}
          hint={option.hint}
          selected={value === option.value}
          onSelect={() => onChange(option.value)}
        />
      ))}
    </OptionGroup>
  );
}
ModePicker.displayName = "ModePicker";

function SectionChip({ label, selected, onToggle }: { label: string; selected: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 border px-2.5 text-caption-m font-medium transition-colors",
        "outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40",
        selected
          ? "border-primary-500 bg-primary-50 text-primary-500"
          : "border-line bg-white text-ink-subtle hover:bg-grey-50",
      )}
    >
      {selected ? <Check className="size-3.5" aria-hidden="true" /> : null}
      {label}
    </button>
  );
}
SectionChip.displayName = "SectionChip";

function SectionPicker({ selected, onChange }: { selected: string[]; onChange: (next: string[]) => void }) {
  const toggle = (element: string) =>
    onChange(selected.includes(element) ? selected.filter((e) => e !== element) : [...selected, element]);
  return (
    <div className="space-y-3 border border-line p-3">
      {TAKEOFF_SECTIONS.map((section) => (
        <div key={section.group}>
          <p className="mb-1.5 text-caption-m font-medium text-ink-muted">{section.group}</p>
          <div className="flex flex-wrap gap-1.5">
            {section.elements.map((element) => (
              <SectionChip
                key={element}
                label={element}
                selected={selected.includes(element)}
                onToggle={() => toggle(element)}
              />
            ))}
          </div>
        </div>
      ))}
      {selected.length === 0 ? <p role="alert" className="text-caption-m text-error-400">Pick at least one section.</p> : null}
    </div>
  );
}
SectionPicker.displayName = "SectionPicker";

// Manual and AI take-offs keep separate revision lineages on the same drawing,
// so only a take-off of the same kind is replaced by measuring again.
function replacedBy(existing: ExistingTakeoff[], kind: TakeoffScopeKind, mode: TakeoffMode): ExistingTakeoff[] {
  return existing.filter((e) => e.scope.kind === kind && ((e.takeoffKind ?? "pdf") === "manual") === (mode === "manual"));
}

/**
 * The one dialog behind "Measure": who measures (Panda AI or the person) and
 * what the take-off covers. A picture has no engine behind it, so it can only
 * be measured by hand and the choice is not shown.
 */
export function MeasurePlanDialog({
  open, onOpenChange, plans, submitting, error, onConfirm, jobProfile, existing = [], initialMode = "ai", initialScope, plainLanguage = false,
}: Props) {
  const scopes = (jobProfile && SCOPES_FOR_PROFILE[jobProfile]) || DEFAULT_MEASURE_SCOPES;
  const aiCanRead = plans.some((p) => MEASURABLE_PLAN.test(p.fileName));
  const [pickedMode, setPickedMode] = useState<TakeoffMode>(initialMode);
  const mode: TakeoffMode = aiCanRead ? pickedMode : "manual";
  const [kind, setKind] = useState<TakeoffScopeKind>(initialScope?.kind ?? scopes[0] ?? "full");
  const [elements, setElements] = useState<string[]>(initialScope?.elements.length ? initialScope.elements : FINISHES_ELEMENTS);

  const pdfCount = plans.filter((p) => PDF_PLAN.test(p.fileName)).length;
  const pictureCount = plans.filter((p) => PICTURE_PLAN.test(p.fileName)).length;
  const dwgCount = plans.length - pdfCount - pictureCount;
  // the title names the drawing, not its file type
  const fileLabel = plans.length === 1 ? plans[0]!.fileName.replace(/\.[a-z0-9]{2,5}$/i, "") : `${plans.length} drawings`;
  // by hand the person draws what they need, so the scope question is noise for them
  const askScope = !(plainLanguage && mode === "manual");
  const scopeKind: TakeoffScopeKind = askScope ? kind : "full";
  const submitDisabled = scopeKind === "sections" && elements.length === 0;
  const replaced = replacedBy(existing, scopeKind, mode);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Measure ${fileLabel}`}
      description={
        plainLanguage
          ? "Nothing is final. Every measurement stays editable after you draw it."
          : "Nothing is final. Every line stays editable, and the take-off only reaches the estimate when you bring it in."
      }
      submitLabel={SUBMIT_LABEL[mode]}
      submitting={submitting}
      submitDisabled={submitDisabled}
      error={error}
      onSubmit={() => onConfirm({ kind: scopeKind, elements: scopeKind === "sections" ? elements : [] }, mode)}
      className="w-[min(560px,calc(100vw-2rem))]"
    >
      {aiCanRead ? <ModePicker value={mode} onChange={setPickedMode} /> : null}
      {askScope ? (
      <OptionGroup label="What to measure">
        {scopes.map((option) => (
          <OptionRow
            key={option}
            title={TAKEOFF_SCOPE_META[option].label}
            hint={TAKEOFF_SCOPE_META[option].description}
            selected={kind === option}
            onSelect={() => setKind(option)}
          />
        ))}
      </OptionGroup>
      ) : null}
      {askScope && kind === "sections" ? <SectionPicker selected={elements} onChange={setElements} /> : null}
      {replaced.length > 0 ? (
        <p className="border border-warning-100 bg-warning-50 px-3 py-2 text-caption-m text-warning-500">
          {replaced.length === 1
            ? `${replaced[0]!.title} already has this take-off (Rev ${replaced[0]!.revision}).`
            : `${replaced.length} of these drawings already have this take-off.`}{" "}
          Measuring again makes the next revision and marks the current one superseded. The earlier revision stays readable.
        </p>
      ) : null}
      {dwgCount > 0 && mode === "ai" ? (
        <p className="bg-grey-50 px-3 py-2 text-caption-m text-ink-muted">
          {dwgCount === 1 ? "The DWG drawing is" : `${dwgCount} DWG drawings are`} read whole by the automated take-off. Scope applies to PDF drawings.
        </p>
      ) : null}
      {pictureCount > 0 ? (
        <p className="bg-grey-50 px-3 py-2 text-caption-m text-ink-muted">
          {pictureCount === 1 ? "The picture opens" : `${pictureCount} pictures open`} as a sheet with no scale. Use Set scale (S) on two points
          a known distance apart, then measure.
        </p>
      ) : null}
    </FormDialog>
  );
}
MeasurePlanDialog.displayName = "MeasurePlanDialog";
