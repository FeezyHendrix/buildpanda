import { ChevronLeft, Printer } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/atoms/table";
import { EmptyState } from "@/components/molecules/empty-state";
import { usePreconSnapshot } from "@/hooks/use-precon";
import { usePreconProgramme } from "@/hooks/use-precon-programme";
import { cn } from "@/lib/utils";

const longDate = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const day = (iso: string | null) => (iso ? longDate.format(new Date(iso)) : "");
const INDENT: Record<number, string> = { 1: "", 2: "pl-10", 3: "pl-14" };

// The programme as a sheet to print or send: the tasks in order with their
// dates. It reads the same record the Programme step edits, so it is never a
// second copy that can drift.
export default function ProgrammeSheetPage() {
  const { sessionId = "" } = useParams<{ sessionId: string }>();
  const { data: snapshot } = usePreconSnapshot(sessionId);
  const { data: programme, isPending, isError } = usePreconProgramme(sessionId);

  if (isPending) {
    return (
      <div className="flex justify-center py-24">
        <Spinner size="md" />
      </div>
    );
  }
  const tasks = (programme?.tasks ?? []).filter((t) => t.status !== "rejected");
  if (isError || !programme || tasks.length === 0) {
    return (
      <div className="p-6">
        <EmptyState title="No programme to print yet" description="Draft the programme on the take-off's Programme step first." />
      </div>
    );
  }
  const parents = new Set(tasks.flatMap((t) => (t.parentTaskId ? [t.parentTaskId] : [])));
  const unchecked = tasks.filter((t) => t.status !== "verified").length;

  return (
    <div className="min-h-full bg-surface-alt pb-16 print:bg-white print:pb-0">
      <div className="sticky top-0 z-10 border-b border-line bg-white print:hidden">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 px-6 py-2.5">
          <Link to={`/measure/takeoff/${sessionId}?step=programme`} className="inline-flex items-center gap-1 text-caption-l font-medium text-primary-600 hover:underline">
            <ChevronLeft className="size-4" aria-hidden="true" />
            Programme
          </Link>
          <Button size="sm" variant="secondary" className="ml-auto" onClick={() => window.print()}>
            <Printer className="mr-1.5 size-3.5" aria-hidden="true" />
            Print or save PDF
          </Button>
        </div>
      </div>
      {unchecked > 0 ? (
        <p className="mx-auto mt-4 max-w-4xl px-6 text-caption-l text-warning-700 print:hidden">
          {unchecked} task{unchecked === 1 ? " is" : "s are"} still a draft. Check them on the Programme step before you send this.
        </p>
      ) : null}
      <article className="mx-auto mt-4 max-w-4xl rounded-none border border-line bg-white px-10 py-10 shadow-card print:mt-0 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <h1 className="text-2xl font-semibold text-ink">Programme of work</h1>
        <p className="mt-1 text-caption-l text-ink-muted">
          {snapshot?.session.title ? `${snapshot.session.title} · ` : ""}
          {day(programme.startDate)} to {day(programme.finishDate)}
        </p>
        <div className="mt-6">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Task</TableHeaderCell>
                <TableHeaderCell align="right">Working days</TableHeaderCell>
                <TableHeaderCell align="right">Start</TableHeaderCell>
                <TableHeaderCell align="right">Finish</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tasks.map((task) => (
                <TableRow key={task.id}>
                  <TableCell className={cn(INDENT[task.outlineLevel] ?? "pl-14", parents.has(task.id) && "font-semibold")}>
                    {task.name}
                    {task.isMilestone ? <span className="ml-2 text-caption-m font-normal text-ink-muted">milestone</span> : null}
                  </TableCell>
                  <TableCell align="right" className="tabular-nums">{task.isMilestone || parents.has(task.id) ? "" : task.durationDays}</TableCell>
                  <TableCell align="right" className="tabular-nums">{day(task.startAt)}</TableCell>
                  <TableCell align="right" className="tabular-nums">{day(task.finishAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="mt-6 text-caption-m text-ink-muted">Durations are working days and exclude weekends.</p>
      </article>
    </div>
  );
}
