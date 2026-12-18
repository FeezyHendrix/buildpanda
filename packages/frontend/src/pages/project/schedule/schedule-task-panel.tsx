import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { cn } from "@/lib/utils";
import type { TaskStory } from "./schedule-reason";

const SLIP_TONE = {
  critical: "border-[#F1C0BC] bg-[#FDF1F0] text-[#9F2A22]",
  float: "border-[#D9E3F7] bg-[#F3F7FE] text-[#1D3F86]",
  done: "border-[#D3E8D6] bg-[#F2F9F3] text-[#24632F]",
} as const;

function Section({ title, items, empty }: { title: string; items: string[]; empty?: string }) {
  if (items.length === 0 && !empty) return null;
  return (
    <section className="flex flex-col gap-1">
      <h4 className="text-sm font-semibold text-black-500">{title}</h4>
      {items.length === 0 ? (
        <p className="text-sm text-grey-450">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm text-black-500">
          {items.map((item) => (
            <li key={item} className="leading-snug">{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h4 className="text-sm font-semibold text-black-500">{label}</h4>
      <p className="text-sm leading-snug text-black-500">{children}</p>
    </section>
  );
}

interface TaskPanelProps {
  name: string;
  story: TaskStory;
  canEdit: boolean;
  unpinning: boolean;
  onUnpin(): void;
  onOpen(): void;
  onClose(): void;
}

/**
 * Why the selected task sits where it does, in sentences, in a details pane
 * under the chart (where Microsoft Project puts its task form), so the bars
 * stay in view. Closes with Escape.
 */
export function ScheduleTaskPanel({ name, story, canEdit, unpinning, onUnpin, onOpen, onClose }: TaskPanelProps) {
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  return (
    <section aria-label={`Why ${name} is scheduled here`} className="border-t border-border bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEEEEE] px-4 py-2.5">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-black-500" title={name}>{name}</h3>
          <p className="text-sm text-grey-450">{story.when}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="md" variant="ghost" onClick={onOpen}>
            Open the activity
          </Button>
          <button type="button" onClick={onClose} aria-label="Close the details" className="p-2 text-grey-450 hover:text-black-500 active:scale-[0.97]">
            <X className="size-4" strokeWidth={1.5} />
          </button>
        </div>
      </header>
      <div className="grid max-h-[260px] grid-cols-1 gap-x-8 gap-y-4 overflow-y-auto px-4 py-3 md:grid-cols-3">
        <div className="flex flex-col gap-3">
          <Line label="Why it starts then">{story.why}</Line>
          {story.slip ? (
            <p className={cn("border px-3 py-2 text-sm leading-snug", SLIP_TONE[story.slip.tone])} title={story.slip.term}>
              {story.slip.text}
            </p>
          ) : null}
          {story.outOfOrder ? (
            <p role="note" className="border border-[#F3D9A8] bg-[#FFF8EB] px-3 py-2 text-sm leading-snug text-black-500">
              Out of order. {story.outOfOrder}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-3">
          {story.pin ? (
            <div className="flex flex-col items-start gap-2">
              <Line label="Pinned date">{story.pin}</Line>
              {canEdit ? (
                <Button size="md" variant="secondary" loading={unpinning} onClick={onUnpin}>
                  Remove the pin
                </Button>
              ) : null}
            </div>
          ) : null}
          <Section title="Waits for" items={story.waitsFor} empty="Nothing: no task comes before it." />
          <Section title="Holds up" items={story.holdsUp} empty="Nothing waits for it." />
        </div>
        <div className="flex flex-col gap-3">
          <Section title="Key dates" items={story.keyDates} />
          <Section title="Delays" items={story.delays} />
          {story.baseline ? <Line label="Baseline">{story.baseline}</Line> : null}
        </div>
      </div>
    </section>
  );
}

ScheduleTaskPanel.displayName = "ScheduleTaskPanel";
