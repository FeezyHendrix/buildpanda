import { useId, useState } from "react";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { INPUT_CLASS } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import type { TenderBasis } from "@/api/tenders";
import { useAbility } from "@/contexts/ability-context";
import { useConfirmBasis } from "@/hooks/use-tender";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatShortDate } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const count = (n: number) => `${n} current document${n === 1 ? "" : "s"}`;

function message(basis: TenderBasis): { title: string; detail: string } {
  const confirmed = basis.confirmation;
  if (basis.state === "confirmed" && confirmed) {
    return {
      title: `Basis confirmed on ${formatShortDate(confirmed.confirmedAt)}${confirmed.confirmedByName ? ` by ${confirmed.confirmedByName}` : ""}`,
      detail: `${count(basis.currentCount)}. Adding or replacing a document will ask for a new confirmation.`,
    };
  }
  if (basis.state === "changed" && confirmed) {
    const { added, removed } = basis.changes;
    const parts = [added ? `${added} added` : null, removed ? `${removed} removed or replaced` : null].filter(Boolean).join(", ");
    return {
      title: "The documents changed after the basis was confirmed",
      detail: `${parts || "The set changed"} since ${formatShortDate(confirmed.confirmedAt)}. Check the register, then confirm the set again.`,
    };
  }
  return {
    title: "The basis is not confirmed",
    detail: `${count(basis.currentCount)}. Confirm that these are the drawings, specifications and addenda the price is based on.`,
  };
}

/**
 * Says whether a person has confirmed the document set this price stands on,
 * and lets them confirm it. Confirming freezes a list of the current
 * documents; it does not analyse or send anything.
 */
export function BasisStrip({ proposalId, basis }: { proposalId: string; basis: TenderBasis }) {
  const canConfirm = useAbility().can("update", "proposals");
  const confirm = useConfirmBasis(proposalId);
  const noteId = useId();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  if (basis.currentCount === 0) return null;

  const settled = basis.state === "confirmed";
  const { title, detail } = message(basis);
  const Icon = settled ? CircleCheck : TriangleAlert;

  function submit() {
    confirm.mutate(
      { note: note.trim() || undefined },
      {
        onSuccess: () => {
          setOpen(false);
          setNote("");
        },
      },
    );
  }

  return (
    <section aria-label="Document basis" className={cn("border px-4 py-3", settled ? "border-line bg-white" : "border-[#F3D9A8] bg-[#FFFBEB]")}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <Icon className={cn("mt-0.5 size-4 shrink-0", settled ? "text-[#008236]" : "text-[#BB4D00]")} strokeWidth={1.75} aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-caption-l font-medium text-ink">{title}</p>
            <p className="mt-0.5 text-caption-m text-ink-subtle">{detail}</p>
            {settled && basis.confirmation?.note ? <p className="mt-1 text-caption-m text-ink-muted">Note: {basis.confirmation.note}</p> : null}
          </div>
        </div>
        {!settled && canConfirm && !open ? (
          <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
            Confirm basis
          </Button>
        ) : null}
      </div>

      {/* the confirmation opens in place: it is a short, deliberate step, not an interruption */}
      <div className={cn("grid transition-[grid-template-rows] duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="min-h-0 overflow-hidden">
          {open ? (
            <div className="mt-3 flex flex-col gap-2 border-t border-[#F3D9A8] pt-3">
              <Label htmlFor={noteId}>Measurement rules and exclusions (optional)</Label>
              <textarea
                id={noteId}
                rows={2}
                maxLength={2000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="For example: measured to BESMM4; external works excluded"
                className={cn(INPUT_CLASS, "h-auto min-h-16 resize-none bg-white py-2")}
              />
              {confirm.isError ? (
                <p role="alert" className="text-caption-m text-[#C10007]">{getApiErrorMessage(confirm.error, "The basis was not confirmed. Try again.")}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" loading={confirm.isPending} onClick={submit}>
                  Confirm {basis.currentCount} document{basis.currentCount === 1 ? "" : "s"}
                </Button>
                <Button size="sm" variant="ghost" disabled={confirm.isPending} onClick={() => setOpen(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
BasisStrip.displayName = "BasisStrip";
