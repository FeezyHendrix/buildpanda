import { Check, CircleAlert, CopyCheck, FileStack, Minus } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { formatShortDate } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { DocumentIntake, IntakeItem } from "./use-document-intake";

const named = (code: string | null, revision: string | null, fallback: string) =>
  [code, revision ? `Rev ${revision}` : null].filter(Boolean).join(" ") || fallback;

/** Only a file still being taken in has a row, so only those phases have an icon. */
function StateIcon({ item }: { item: IntakeItem }) {
  const phase = item.state.phase;
  if (phase === "failed") return <CircleAlert className="size-4 text-[#C10007]" strokeWidth={1.75} aria-hidden="true" />;
  if (phase === "duplicate") return <CopyCheck className="size-4 text-[#BB4D00]" strokeWidth={1.75} aria-hidden="true" />;
  if (phase === "revision") return <FileStack className="size-4 text-[#BB4D00]" strokeWidth={1.75} aria-hidden="true" />;
  return <Spinner size="xs" />;
}

function statusLine(item: IntakeItem): string {
  const { state } = item;
  switch (state.phase) {
    case "uploading": return state.percent > 0 ? `Uploading, ${state.percent}%` : "Uploading";
    case "registering": return "Adding to the register";
    case "done": return state.replaced ? "Added as the new revision" : "Added to the register";
    case "skipped": return "Skipped. Not in the register.";
    case "failed": return state.message;
    case "duplicate":
      return `This exact file is already in the register as ${named(state.conflict.existingSheetCode, state.conflict.existingRevision, state.conflict.existingLabel ?? state.conflict.existingFileName)}.`;
    case "revision":
      return `${state.conflict.candidateSheetCode ?? "This sheet"} is already in the register as ${state.conflict.candidateRevision ? `Rev ${state.conflict.candidateRevision}` : state.conflict.candidateFileName}, added ${formatShortDate(state.conflict.candidateUploadedAt)}. Is this file its new revision?`;
  }
}

function IntakeRow({ item, intake }: { item: IntakeItem; intake: DocumentIntake }) {
  const { state } = item;
  const waiting = state.phase === "duplicate" || state.phase === "revision";
  return (
    <li className="relative flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3">
      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
        <StateIcon item={item} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-caption-l font-medium text-ink" title={item.name}>{item.name}</p>
        <p className={cn("text-caption-m", state.phase === "failed" ? "text-[#C10007]" : waiting ? "text-ink-subtle" : "text-ink-muted")} aria-live="polite">
          {statusLine(item)}
        </p>
      </div>
      {/* nothing is replaced by default: the first choice always keeps what is in the register */}
      {state.phase === "revision" ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => intake.resolve(item, "keep_both")}>Keep as a separate sheet</Button>
          <Button size="sm" variant="outline" onClick={() => intake.resolve(item, "replace")}>
            Replace {state.conflict.candidateRevision ? `Rev ${state.conflict.candidateRevision}` : "the current sheet"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => intake.resolve(item, "skip")}>Skip</Button>
        </div>
      ) : null}
      {state.phase === "duplicate" ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => intake.resolve(item, "skip")}>Skip this file</Button>
          <Button size="sm" variant="ghost" onClick={() => intake.resolve(item, "add_anyway")}>Add a second copy</Button>
        </div>
      ) : null}
      {state.phase === "failed" ? (
        <Button size="sm" variant="outline" onClick={() => intake.retry(item)}>Try again</Button>
      ) : null}
      {state.phase === "uploading" ? (
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-grey-100">
          <span className="block h-full origin-left bg-primary-500 transition-transform duration-200 ease-out" style={{ transform: `scaleX(${state.percent / 100})` }} />
        </span>
      ) : null}
    </li>
  );
}

/**
 * The files being taken in. A file that is uploading, failed or waiting for an
 * answer has its own row; the ones that are finished fold into one line, so
 * the register below stays in view.
 */
export function IntakeList({ intake }: { intake: DocumentIntake }) {
  if (intake.items.length === 0) return null;
  const open = intake.items.filter((item) => item.state.phase !== "done" && item.state.phase !== "skipped");
  const added = intake.items.filter((item) => item.state.phase === "done").length;
  const skipped = intake.items.filter((item) => item.state.phase === "skipped").length;
  const heading =
    intake.waiting > 0
      ? `${intake.waiting} file${intake.waiting === 1 ? " needs" : "s need"} your answer`
      : intake.active > 0
        ? `Taking in ${intake.active} file${intake.active === 1 ? "" : "s"}`
        : open.length > 0
          ? `${open.length} file${open.length === 1 ? " was" : "s were"} not added`
          : "Files taken in";
  const finished = [
    added > 0 ? `${added} file${added === 1 ? "" : "s"} added to the register` : null,
    skipped > 0 ? `${skipped} skipped` : null,
  ].filter(Boolean).join(", ");

  return (
    <section aria-label="Files being added" className="border border-line">
      <header className="border-b border-line bg-grey-50 px-4 py-2">
        <h3 className="text-caption-m font-semibold text-ink" aria-live="polite">{heading}</h3>
      </header>
      <ul className="divide-y divide-line-hair">
        {open.map((item) => (
          <IntakeRow key={item.id} item={item} intake={intake} />
        ))}
        {finished ? (
          <li className="flex items-center justify-between gap-3 px-4 py-2">
            <p className="flex items-center gap-3 text-caption-m text-ink-subtle">
              {added > 0 ? (
                // the tick pops each time another file lands: the one moment this list celebrates
                <span key={added} className="flex size-4 animate-pop items-center justify-center rounded-full bg-[#008236] text-white motion-reduce:animate-none">
                  <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                </span>
              ) : (
                // nothing was added, so nothing is ticked: a skipped file is not a success
                <Minus className="size-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
              )}
              {finished}
            </p>
            <Button size="sm" variant="ghost" className="-mr-3" onClick={intake.clearFinished}>Clear</Button>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
IntakeList.displayName = "IntakeList";
