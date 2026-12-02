import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { Select } from "@/components/atoms/select";
import { useDownloadPeriodReport } from "@/hooks/use-daily-logs";
import { REPORT_PERIOD_OPTIONS, type ReportPeriod } from "@/lib/project-types";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const LABEL = "text-xs font-semibold text-grey-450";

/** Download a report that covers a week, a month or longer, starting from a chosen date. */
export function ReportMenu({ projectId, today }: { projectId: string; today: string }) {
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState<ReportPeriod>("weekly");
  const [date, setDate] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const download = useDownloadPeriodReport();

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <Button variant="outline" size="lg" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="gap-2">
        <Download className="size-4" strokeWidth={1.5} />
        Download Report
        <ChevronDown className={cn("size-4 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none", open && "rotate-180")} strokeWidth={1.5} />
      </Button>

      <div
        className={cn(
          "absolute right-0 top-full z-50 mt-2 flex w-[300px] origin-top-right flex-col gap-3 border border-[#EBEBEB] bg-white p-4 shadow-lg",
          "transition-[opacity,scale,visibility] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
          open ? "visible scale-100 opacity-100 duration-[180ms]" : "pointer-events-none invisible scale-[0.96] opacity-0 duration-[120ms]",
        )}
      >
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Period</span>
          <Select options={REPORT_PERIOD_OPTIONS} value={period} onChange={(v) => v && setPeriod(v as ReportPeriod)} listClassName="!h-40" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Starting from</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-10 w-full border border-[#EBEBEB] bg-white px-3 text-caption-l text-black-500 outline-none focus:border-[#111827]"
          />
        </label>
        <Button
          variant="primary"
          loading={download.isPending}
          className="w-full justify-center"
          onClick={() =>
            download.mutate(
              { projectId, period, date: date || today },
              { onSuccess: () => setOpen(false), onError: () => toast("Could not download report") },
            )
          }
        >
          Download
        </Button>
      </div>
    </div>
  );
}

ReportMenu.displayName = "ReportMenu";
