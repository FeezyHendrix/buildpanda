import { useState } from "react";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { INPUT_BASE_CLASS } from "@/components/atoms/input";
import type { DailyLogEscalation, DailyLogVisitor } from "@/api/daily-log-records";
import { useResolveEscalation } from "@/hooks/use-daily-log-records";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const times = (v: DailyLogVisitor) => (v.timeIn || v.timeOut ? `${v.timeIn ?? "?"} to ${v.timeOut ?? "?"}` : null);

function VisitorLine({ visitor }: { visitor: DailyLogVisitor }) {
  const details = [visitor.company, times(visitor), visitor.purpose].filter(Boolean).join(" · ");
  return (
    <li className="text-caption-l">
      <span className="font-medium text-black-500">{visitor.name}</span>
      {details ? <span className="text-grey-450"> · {details}</span> : null}
    </li>
  );
}

interface EscalationItemProps {
  projectId: string;
  escalation: DailyLogEscalation;
  canResolve: boolean;
  voided: boolean;
}

/** One escalation: what it is, who it went to, and its state. The people it concerns can close it with a note. */
export function EscalationItem({ projectId, escalation, canResolve, voided }: EscalationItemProps) {
  const [resolving, setResolving] = useState(false);
  const [note, setNote] = useState("");
  const resolve = useResolveEscalation(projectId);
  const open = escalation.status === "open";

  return (
    <li className="flex flex-col gap-1 border-l-2 border-[#EBEBEB] pl-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("text-caption-l font-semibold text-black-500", voided && "line-through")}>{escalation.title}</span>
        {escalation.priority === "urgent" ? <Badge tone="danger" size="sm" dot>Urgent</Badge> : null}
        <Badge tone={open ? "warning" : "success"} size="sm" dot>{open ? "Open" : "Resolved"}</Badge>
      </div>
      {escalation.details ? <p className="max-w-[75ch] text-caption-l text-black-500">{escalation.details}</p> : null}
      <p className="text-xs text-grey-450">
        Raised by {escalation.raisedByName}, sent to {escalation.escalatedToName ?? "the project managers"}
      </p>
      {!open ? (
        <p className="max-w-[75ch] bg-[#FAFAFA] px-3 py-2 text-xs text-grey-450">
          <span className="font-semibold text-black-500">Resolved by {escalation.resolvedByName ?? "someone"}.</span> {escalation.resolution}
        </p>
      ) : null}
      {open && canResolve && !voided ? (
        resolving ? (
          <form
            className="mt-1 flex max-w-[75ch] flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              resolve.mutate(
                { escalationId: escalation.id, resolution: note },
                {
                  onSuccess: () => {
                    setResolving(false);
                    toast("Escalation resolved", "success");
                  },
                  onError: (err) => toast(getApiErrorMessage(err, "Could not resolve the escalation")),
                },
              );
            }}
          >
            <label htmlFor={`resolve-${escalation.id}`} className="sr-only">How it was resolved</label>
            <textarea
              id={`resolve-${escalation.id}`}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="How it was resolved"
              className={cn(INPUT_BASE_CLASS, "min-h-16 resize-y py-2")}
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" loading={resolve.isPending} disabled={!note.trim()}>Mark resolved</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setResolving(false)}>Cancel</Button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setResolving(true)} className="self-start text-xs font-semibold text-black-500 underline-offset-2 hover:underline">
            Resolve
          </button>
        )
      ) : null}
    </li>
  );
}

EscalationItem.displayName = "EscalationItem";

interface EntryRecordsProps {
  projectId: string;
  visitors: DailyLogVisitor[];
  escalations: DailyLogEscalation[];
  userId: string | null;
  /** A daily log manager may resolve any escalation. */
  canManage: boolean;
  voided: boolean;
}

/** The visitors and escalations written with an entry, under its text. */
export function EntryRecords({ projectId, visitors, escalations, userId, canManage, voided }: EntryRecordsProps) {
  if (visitors.length === 0 && escalations.length === 0) return null;
  return (
    <div className={cn("mt-3 flex flex-col gap-3", voided && "opacity-60")}>
      {visitors.length > 0 ? (
        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-grey-450">Visitors</h4>
          <ul className="mt-1 flex flex-col gap-0.5">
            {visitors.map((v) => <VisitorLine key={v.id} visitor={v} />)}
          </ul>
        </section>
      ) : null}
      {escalations.length > 0 ? (
        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-grey-450">Escalations</h4>
          <ul className="mt-1 flex flex-col gap-3">
            {escalations.map((e) => (
              <EscalationItem
                key={e.id}
                projectId={projectId}
                escalation={e}
                voided={voided}
                canResolve={canManage || (userId !== null && (e.escalatedToId === userId || e.raisedById === userId))}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

EntryRecords.displayName = "EntryRecords";
