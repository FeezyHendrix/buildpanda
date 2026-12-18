import { useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { cn } from "@/lib/utils";
import type { TaskStory } from "./schedule-reason";

const SLIP_TONE = { critical: "text-[#B42318]", float: "text-black-500", done: "text-[#24632F]" } as const;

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
 * One line under the chart for the selected task: its dates, why it starts
 * then and its room to slip, with the way into the full activity. Closes
 * with Escape.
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
    <section aria-label={`Why ${name} is scheduled here`} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-white px-3 py-2 text-sm">
      <p className="min-w-0 flex-1 leading-snug text-black-500">
        <span className="font-semibold">{name}</span>
        <span className="text-grey-450"> · {story.when} · </span>
        {story.why}
        {story.slip ? <span className={cn("font-medium", SLIP_TONE[story.slip.tone])} title={story.slip.term}> {story.slip.text}</span> : null}
        {story.outOfOrder ? <span className="text-[#B25E09]"> {story.outOfOrder}</span> : null}
      </p>
      <div className="flex items-center gap-1">
        {canEdit && story.pinHolds ? (
          <Button size="md" variant="ghost" loading={unpinning} onClick={onUnpin}>
            Remove the pin
          </Button>
        ) : null}
        <Button size="md" variant="ghost" onClick={onOpen}>
          Open the activity
        </Button>
        <button type="button" onClick={onClose} aria-label="Close the details" className="p-2 text-grey-450 hover:text-black-500 active:scale-[0.97]">
          <X className="size-4" strokeWidth={1.5} />
        </button>
      </div>
    </section>
  );
}

ScheduleTaskPanel.displayName = "ScheduleTaskPanel";
