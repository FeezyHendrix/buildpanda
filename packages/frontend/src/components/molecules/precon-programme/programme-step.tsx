import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/atoms/button";
import { ProgressBar } from "@/components/atoms/progress-bar";
import { Spinner } from "@/components/atoms/spinner";
import { preconApi, type PreconProgramme } from "@/api/precon";
import { preconKeys } from "@/hooks/query-keys";
import { useGeneratePreconProgramme, usePreconProgramme, useSetPreconProgrammeStart } from "@/hooks/use-precon";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { ProgrammeChart } from "./programme-chart";
import { ProgrammeTable } from "./programme-table";
import { INPUT_SM_CLASS } from "@/components/atoms/input";
import { useMeasureProfile } from "@/lib/measure-profile";

// Step 3 of the take-off: the programme drafted from the verified bill, in two
// views of the same rows. Panda AI drafts tasks, durations, milestones and
// dependencies; the scheduler computes dates, float and the critical path; a
// person verifies or edits any of it here.

const DRAFT_TIMEOUT_MS = 5 * 60 * 1000;
const PROGRAMME_FEED = /programme/i;
const PROGRAMME_FAILED = /programme generation failed/i;
const longDate = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" });

type View = "table" | "chart";

const formatDate = (iso: string | null) => {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : longDate.format(date);
};
const fingerprintOf = (p: PreconProgramme | undefined) => (p ? `${p.tasks.length}:${p.tasks[0]?.id ?? ""}` : "");
const slugify = (value: string) => value.replace(/[^a-z0-9]+/gi, "-").slice(0, 60);

function ViewToggle({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  return (
    <div role="tablist" aria-label="Programme view" className="inline-flex overflow-hidden rounded-none border border-line">
      {(["table", "chart"] as const).map((v) => (
        <Button
          key={v}
          type="button"
          role="tab"
          size="sm"
          variant="ghost"
          aria-selected={view === v}
          className={cn(view === v ? "bg-primary-50 text-primary-700" : "text-ink-muted")}
          onClick={() => onChange(v)}
        >
          {v === "table" ? "Table" : "Chart"}
        </Button>
      ))}
    </div>
  );
}
ViewToggle.displayName = "ViewToggle";

interface Props {
  sessionId: string;
  sessionTitle: string;
  editable?: boolean;
}

export function ProgrammeStep({ sessionId, sessionTitle, editable = true }: Props) {
  const { plain } = useMeasureProfile();
  const navigate = useNavigate();
  const [view, setView] = useState<View>("table");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [awaited, setAwaited] = useState<{ fingerprint: string; deadline: number } | null>(null);
  const [exporting, setExporting] = useState(false);

  // Drafting progress arrives on the realtime feed; the programme has no status
  // of its own, so "still drafting" means the task list has not changed yet.
  const { data: feed = [] } = useQuery({
    queryKey: preconKeys.progressFeed(sessionId),
    queryFn: () => [] as string[],
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const latestMessage = useMemo(() => [...feed].reverse().find((m) => PROGRAMME_FEED.test(m)) ?? null, [feed]);
  const failed = latestMessage !== null && PROGRAMME_FAILED.test(latestMessage);

  const generate = useGeneratePreconProgramme(sessionId);
  const setStart = useSetPreconProgrammeStart(sessionId);
  const stillDrafting = (current: PreconProgramme | undefined) =>
    awaited !== null && !failed && fingerprintOf(current) === awaited.fingerprint;
  const { data: programme, isPending } = usePreconProgramme(sessionId, {
    drafting: (current) => stillDrafting(current) && Date.now() < (awaited?.deadline ?? 0),
  });

  const tasks = programme?.tasks ?? [];
  const progress = programme?.progress ?? { total: 0, verified: 0 };
  const criticalCount = tasks.filter((t) => t.isCritical && t.status !== "rejected" && !tasks.some((c) => c.parentTaskId === t.id)).length;
  const unverified = tasks.filter((t) => t.status !== "verified" && t.status !== "rejected").length;
  const drafting = stillDrafting(programme) && Date.now() < (awaited?.deadline ?? 0);
  const timedOut = stillDrafting(programme) && !drafting;

  const startDraft = () => {
    const current = fingerprintOf(programme);
    generate.mutate(undefined, {
      onSuccess: () => setAwaited({ fingerprint: current, deadline: Date.now() + DRAFT_TIMEOUT_MS }),
      onError: (error) => toast(getApiErrorMessage(error, "Could not start the programme draft."), "error"),
    });
  };

  async function download() {
    setExporting(true);
    try {
      const blob = await preconApi.exportProgrammeXml(sessionId);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `programme-${slugify(sessionTitle)}.xml`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast(getApiErrorMessage(error, "Could not export the programme."), "error");
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-none border border-line bg-white">
      <header className="flex flex-wrap items-center gap-3 border-b border-line-hair px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-caption-l font-semibold text-black-500">Programme of work</h2>
          <p className="text-caption-m text-ink-muted">
            {tasks.length > 0
              ? plain
                ? `${formatDate(programme?.startDate ?? null)} to ${formatDate(programme?.finishDate ?? null)} · ${progress.verified} of ${progress.total} tasks checked${criticalCount > 0 ? ` · ${criticalCount} set the finish date` : ""}`
                : `${formatDate(programme?.startDate ?? null)} → ${formatDate(programme?.finishDate ?? null)} · ${progress.verified} of ${progress.total} tasks verified${criticalCount > 0 ? ` · ${criticalCount} on the critical path` : ""}`
              : plain
                ? "The work you measured, in order, with a time for each task. BuildPanda works out the dates."
                : "Panda AI drafts tasks, durations and dependencies from the verified bill. The scheduler works out dates and the critical path."}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {tasks.length > 0 ? <ViewToggle view={view} onChange={setView} /> : null}
          {tasks.length > 0 ? (<>
          <label className="flex items-center gap-1.5 text-caption-m text-ink-muted">
            Start
            <input
              type="date"
              className={INPUT_SM_CLASS}
              value={programme ? programme.startDate.slice(0, 10) : ""}
              disabled={!programme || !editable || setStart.isPending}
              onChange={(e) => {
                if (e.target.value.length !== 10) return;
                setStart.mutate(e.target.value, {
                  onError: (error) => toast(getApiErrorMessage(error, "Could not move the programme start."), "error"),
                });
              }}
            />
          </label>
          {editable ? (
            <Button size="sm" variant="secondary" loading={generate.isPending} disabled={drafting} onClick={startDraft}>
              {unverified > 0 ? (plain ? `Redraft ${unverified} unchecked` : `Redraft ${unverified} unverified`) : "Redraft programme"}
            </Button>
          ) : null}
          <Button size="sm" variant="secondary" onClick={() => navigate(`/measure/takeoff/${sessionId}/programme`)}>
            Print or save PDF
          </Button>
          <Button size="sm" variant="secondary" loading={exporting} onClick={() => void download()}>
            Download for Microsoft Project
          </Button>
          </>) : null}
        </div>
      </header>

      {tasks.length > 0 ? (
        <ProgressBar value={progress.verified} max={Math.max(1, progress.total)} tone="success" size="sm" className="rounded-none" />
      ) : null}

      {drafting ? (
        <div className="flex items-center gap-3 border-b border-line-hair bg-primary-50 px-4 py-2.5">
          <Spinner size="xs" />
          <p className="truncate text-caption-m text-primary-700">{plain ? "Panda is putting the work in order and estimating how long each task takes." : (latestMessage ?? "Sequencing work packages and estimating durations from the bill.")}</p>
        </div>
      ) : null}
      {failed ? <p className="border-b border-line-hair bg-error-50 px-4 py-2 text-caption-m text-error-600">{latestMessage}</p> : null}
      {timedOut ? (
        <p className="border-b border-line-hair bg-warning-50 px-4 py-2 text-caption-m text-warning-600">
          The draft is taking longer than expected. Reload the page to check whether Panda AI has finished.
        </p>
      ) : null}

      {isPending ? (
        <div className="flex justify-center py-12">
          <Spinner size="md" />
        </div>
      ) : tasks.length === 0 ? (
        <div className="px-4 py-12 text-center">
          <p className="text-caption-l font-semibold text-ink">{plain ? "No programme yet" : "No programme drafted yet"}</p>
          <p className="mx-auto mt-2 max-w-md text-caption-m text-ink-muted">
            {plain
              ? "Panda drafts the tasks for the work you measured, with a time for each and the order they happen in. Check them before you plan around them."
              : "Every measured element becomes a work package with a duration, a stated basis and its dependencies. Review them before anyone plans against them."}
          </p>
          {editable ? (
            <Button className="mt-4" loading={generate.isPending || drafting} onClick={startDraft}>
              {plain ? "Draft the programme" : "Draft programme"}
            </Button>
          ) : null}
        </div>
      ) : view === "chart" ? (
        <ProgrammeChart sessionId={sessionId} programme={programme!} editable={editable} onSelectTask={setSelectedTaskId} />
      ) : (
        <ProgrammeTable sessionId={sessionId} programme={programme!} editable={editable} selectedTaskId={selectedTaskId} onSelectTask={setSelectedTaskId} />
      )}
    </section>
  );
}
ProgrammeStep.displayName = "ProgrammeStep";
