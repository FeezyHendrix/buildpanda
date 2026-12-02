import { useEffect, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Sparkles, X } from "lucide-react";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { ChangePreview } from "@/components/molecules/precon-assist/change-preview";
import type { AssistSurface, AssistViewerContext, ChangeSet, ViewerCommand, ViewerTool } from "@/api/precon-assist";
import {
  useApplyChangeSet,
  useDiscardChangeSet,
  useProposeChangeSet,
  useUndoChangeSet,
} from "@/hooks/use-precon-assist";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { INPUT_CLASS } from "@/components/atoms/input";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  surface: AssistSurface;
  surfaceLabel: string;
  // what the user is looking at, so "this sheet" resolves on the server
  context?: AssistViewerContext;
  // viewer changes are executed here, in the browser, once the set is applied
  onViewerCommand?: (command: ViewerCommand) => void;
  /** A request made outside the drawer. A new `seq` sends it once, as if typed here. */
  request?: { seq: number; text: string } | null;
}

const SURFACE_HINT: Record<AssistSurface, string> = {
  bill: 'Try "reject every line under 0.5 m²", "set this sheet to 1:100", "zoom in", "switch to the area tool so I can measure the kitchen", or "verify the door and window lines".',
  programme: 'Try "shorten blockwork by five days without moving roof-on" or "mark the substructure tasks verified".',
  estimate: "Not available on the estimate yet.",
  pack: "Not available on the pack yet.",
  risks: "Not available on the risk register yet.",
};

function PlanList({ plan }: { plan: string[] }) {
  return (
    <section className="rounded-none border border-line bg-white px-4 py-3">
      <div className="mb-1.5 flex items-center gap-2">
        <Sparkles className="size-3.5 text-primary-600" aria-hidden="true" />
        <p className="text-caption-m font-medium uppercase text-ink-muted">Plan</p>
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-caption-l text-ink">
        {plan.map((step, index) => (
          <li key={index}>{step}</li>
        ))}
      </ol>
    </section>
  );
}
PlanList.displayName = "PlanList";

export function AssistDrawer({ open, onOpenChange, sessionId, surface, surfaceLabel, context, onViewerCommand, request = null }: Props) {
  const [prompt, setPrompt] = useState("");
  const [changeSet, setChangeSet] = useState<ChangeSet | null>(null);
  const [editing, setEditing] = useState(true);

  const propose = useProposeChangeSet(sessionId);
  const apply = useApplyChangeSet(sessionId);
  const undo = useUndoChangeSet(sessionId);
  const discard = useDiscardChangeSet(sessionId);

  const submit = (override?: string) => {
    const text = (override ?? prompt).trim();
    if (text.length < 3) return;
    propose.mutate(
      { sessionId, surface, prompt: text, context },
      {
        onSuccess: (set) => {
          setChangeSet(set);
          setEditing(false);
        },
        onError: (e) => toast(getApiErrorMessage(e, "Panda AI could not make a plan."), "error"),
      },
    );
  };

  // send each outside request exactly once; re-renders and re-opens do not repeat it
  const sentSeq = useRef<number | null>(null);
  useEffect(() => {
    if (!request || sentSeq.current === request.seq) return;
    sentSeq.current = request.seq;
    setPrompt(request.text);
    setChangeSet(null);
    setEditing(true);
    submit(request.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the request, not on submit's identity
  }, [request?.seq]);

  const run = (action: typeof apply, verb: string) => {
    if (!changeSet) return;
    action.mutate(changeSet.id, {
      onSuccess: (set) => {
        setChangeSet(set);
        if (verb === "Applied" && onViewerCommand) {
          for (const change of set.changes) {
            if (change.entity !== "viewer") continue;
            onViewerCommand({
              tool: typeof change.after["tool"] === "string" ? (change.after["tool"] as ViewerTool) : undefined,
              sheetId: typeof change.after["sheetId"] === "string" ? change.after["sheetId"] : undefined,
              zoom: typeof change.after["zoom"] === "string" ? (change.after["zoom"] as ViewerCommand["zoom"]) : undefined,
            });
          }
        }
        toast(`${verb} ${set.appliedResult?.applied ?? set.changes.length} change${set.changes.length === 1 ? "" : "s"}.`, "success");
      },
      onError: (e) => toast(getApiErrorMessage(e, `Could not ${verb.toLowerCase()} the changes.`), "error"),
    });
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/20 transition-opacity data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
        <Dialog.Popup
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex w-[min(520px,100vw)] flex-col border-l border-line bg-grey-50 shadow-drawer outline-none",
            "transition-transform duration-300 ease-out data-[starting-style]:translate-x-full data-[ending-style]:translate-x-full",
          )}
        >
          <header className="flex items-center gap-3 border-b border-line bg-white px-5 py-4">
            <Sparkles className="size-4 text-primary-600" aria-hidden="true" />
            <Dialog.Title className="text-body-s font-semibold text-ink">Ask Panda AI</Dialog.Title>
            <Badge tone="accent">{surfaceLabel}</Badge>
            <Dialog.Close
              aria-label="Close"
              className="ml-auto flex size-8 items-center justify-center rounded-none text-ink-muted hover:bg-grey-100 focus-visible:shadow-focus"
            >
              <X className="size-4" aria-hidden="true" />
            </Dialog.Close>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
            <section className="rounded-none border border-line bg-white px-4 py-3">
              <label className="text-caption-m font-medium uppercase text-ink-muted" htmlFor="assist-prompt">
                What should change?
              </label>
              <textarea
                id="assist-prompt"
                rows={3}
                value={prompt}
                readOnly={!editing}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
                }}
                placeholder={SURFACE_HINT[surface]}
                className={cn(INPUT_CLASS, "mt-1.5 h-auto min-h-24 resize-none py-3", !editing && "text-ink-muted")}
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-caption-m text-black-300">{editing ? "⌘↩ to send" : "Read the plan below before applying."}</p>
                {editing ? (
                  <Button size="sm" loading={propose.isPending} disabled={prompt.trim().length < 3} onClick={() => submit()}>
                    Preview changes
                  </Button>
                ) : changeSet?.status === "proposed" ? (
                  <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                    Change the plan
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditing(true);
                      setChangeSet(null);
                    }}
                  >
                    New request
                  </Button>
                )}
              </div>
            </section>

            {propose.isPending ? (
              <p className="px-1 text-caption-l text-ink-muted">Panda AI is reading the {surfaceLabel.toLowerCase()} and drafting a plan…</p>
            ) : null}

            {changeSet ? (
              <>
                <PlanList plan={changeSet.plan} />
                <ChangePreview
                  changeSet={changeSet}
                  applying={apply.isPending}
                  undoing={undo.isPending}
                  discarding={discard.isPending}
                  onApply={() => run(apply, "Applied")}
                  onUndo={() => run(undo, "Undid")}
                  onDiscard={() =>
                    discard.mutate(changeSet.id, {
                      onSuccess: () => {
                        setChangeSet(null);
                        setEditing(true);
                      },
                      onError: (e) => toast(getApiErrorMessage(e, "Could not discard the plan."), "error"),
                    })
                  }
                />
              </>
            ) : null}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
AssistDrawer.displayName = "AssistDrawer";
