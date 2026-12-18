import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { RaiseDelayDialog } from "@/components/molecules/raise-delay-dialog";
import type { PossibleDelay } from "@/api/possible-delays";
import { useEscalations } from "@/hooks/use-daily-log-records";
import { useDelayReasons } from "@/hooks/use-delay-reasons";
import { useConfirmPossibleDelay, useDismissPossibleDelay, usePossibleDelays } from "@/hooks/use-possible-delays";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { EscalationItem } from "./entry-records";

interface NeedsAttentionProps {
  projectId: string;
  userId: string | null;
  /** A daily log manager may resolve any escalation. */
  canManageLog: boolean;
  /** A schedule manager decides on possible delays. */
  canManageSchedule: boolean;
}

const dayLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

interface DelayRowProps {
  delay: PossibleDelay;
  canDecide: boolean;
  dismissing: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}

function PossibleDelayRow({ delay, canDecide, dismissing, onConfirm, onDismiss }: DelayRowProps) {
  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-caption-l font-semibold text-black-500">{delay.activityName}</span>
          <Badge tone="warning" size="sm">{delay.reasonName}</Badge>
          {delay.daysLost ? <span className="text-xs tabular-nums text-grey-450">{delay.daysLost} day{delay.daysLost === 1 ? "" : "s"} lost, as written</span> : null}
        </div>
        <p className="mt-0.5 text-caption-l text-black-500">{delay.summary}</p>
        <p className="mt-0.5 max-w-[75ch] text-xs text-grey-450">
          <q>{delay.evidence}</q> {delay.writtenBy ? `${delay.writtenBy}, ` : ""}{dayLabel(delay.logDate)}
        </p>
      </div>
      {canDecide ? (
        <div className="flex shrink-0 gap-2">
          <Button size="sm" onClick={onConfirm}>Record delay</Button>
          <Button size="sm" variant="ghost" loading={dismissing} onClick={onDismiss}>Dismiss</Button>
        </div>
      ) : null}
    </li>
  );
}

/**
 * What the diary has raised that someone still has to act on: delays Panda AI
 * read in the entries, waiting for a schedule manager, and open escalations.
 * Nothing shows when nothing is waiting.
 */
export function NeedsAttention({ projectId, userId, canManageLog, canManageSchedule }: NeedsAttentionProps) {
  const { data: escalations = [] } = useEscalations(projectId, "open");
  const { data: delays = [] } = usePossibleDelays(projectId, "pending");
  const { data: reasons = [] } = useDelayReasons();
  const confirm = useConfirmPossibleDelay(projectId);
  const dismiss = useDismissPossibleDelay(projectId);
  const [confirming, setConfirming] = useState<PossibleDelay | null>(null);

  if (escalations.length === 0 && delays.length === 0) return null;

  return (
    <div className="mt-6 border-[0.5px] border-border bg-white">
      {delays.length > 0 ? (
        <section className="px-5 py-4">
          <h2 className="flex items-center gap-2 text-caption-l font-semibold text-black-500">
            <Sparkles className="size-4 text-grey-450" strokeWidth={1.5} aria-hidden />
            Possible delays read from the logs
            <span className="font-normal tabular-nums text-grey-450">{delays.length}</span>
          </h2>
          <p className="mt-0.5 text-xs text-grey-450">
            {canManageSchedule
              ? "Panda AI found these in the entries. Recording one adds it to the delay register and moves the programme by the days lost you set."
              : "Panda AI found these in the entries. A schedule manager decides whether to record them."}
          </p>
          <ul className="mt-3 divide-y divide-[#EEEEEE]">
            {delays.map((delay) => (
              <PossibleDelayRow
                key={delay.id}
                delay={delay}
                canDecide={canManageSchedule}
                dismissing={dismiss.isPending && dismiss.variables === delay.id}
                onConfirm={() => setConfirming(delay)}
                onDismiss={() =>
                  dismiss.mutate(delay.id, {
                    onSuccess: () => toast("Possible delay dismissed", "success"),
                    onError: (err) => toast(getApiErrorMessage(err, "Could not dismiss it")),
                  })
                }
              />
            ))}
          </ul>
        </section>
      ) : null}

      {escalations.length > 0 ? (
        <section className="border-t border-[#EEEEEE] px-5 py-4 first:border-t-0">
          <h2 className="text-caption-l font-semibold text-black-500">
            Open escalations <span className="font-normal tabular-nums text-grey-450">{escalations.length}</span>
          </h2>
          <ul className="mt-3 flex flex-col gap-4">
            {escalations.map((e) => (
              <EscalationItem
                key={e.id}
                projectId={projectId}
                escalation={e}
                voided={false}
                canResolve={canManageLog || (userId !== null && (e.escalatedToId === userId || e.raisedById === userId))}
              />
            ))}
          </ul>
        </section>
      ) : null}

      <RaiseDelayDialog
        open={confirming !== null}
        onOpenChange={(next) => {
          if (!next) setConfirming(null);
        }}
        activityName={confirming?.activityName ?? ""}
        reasons={reasons}
        prefill={
          confirming
            ? {
                reasonCode: confirming.reasonCode,
                description: `${confirming.summary}. From the daily log of ${dayLabel(confirming.logDate)}: "${confirming.evidence}"`,
                startedAt: `${confirming.logDate}T08:00:00`,
                daysLost: confirming.daysLost ?? 0,
              }
            : undefined
        }
        isSubmitting={confirm.isPending}
        error={confirm.error ? getApiErrorMessage(confirm.error, "Could not record the delay") : null}
        onSubmit={(values) => {
          if (!confirming) return;
          confirm.mutate(
            { id: confirming.id, body: { ...values, endedAt: values.endedAt ?? undefined } },
            {
              onSuccess: () => {
                setConfirming(null);
                toast(`Delay recorded on ${confirming.activityName}`, "success");
              },
            },
          );
        }}
      />
    </div>
  );
}

NeedsAttention.displayName = "NeedsAttention";
