import { DIALOG_BACKDROP, DIALOG_TITLE, DRAWER_POPUP_MOTION } from "@/components/atoms/dialog-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/atoms/avatar";
import { Button } from "@/components/atoms/button";
import { useTaskDetail } from "@/hooks/use-tasks";
import { toast } from "@/lib/toast";
import { htmlToText, PriorityBadge } from "./task-ui";
import type { Task } from "@/lib/project-types";
import { TaskImageGallery } from "./task-image-gallery";
import { TaskCommentsPanel } from "./task-comments-panel";
import { TaskCompleteToggle } from "./task-complete-toggle";
import { Badge } from "@/components/atoms/badge";
import { formatLongDate } from "@/lib/formatters";

interface TaskDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  taskId: string | null;
  task?: Task | null;
  isDone?: boolean;
  onToggleComplete?: (task: Task) => void;
}

export function TaskDetailSheet({
  open,
  onOpenChange,
  projectId,
  taskId,
  task,
  isDone = false,
  onToggleComplete,
}: TaskDetailSheetProps) {
  const { data: detail } = useTaskDetail(projectId, taskId);
  const displayTask = (detail as unknown as Task) ?? task;

  const [expanded, setExpanded] = useState(false);
  const [isClamped, setIsClamped] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const descRef = useRef<HTMLDivElement>(null);

  function copyTaskLink(): void {
    if (!task) return;
    const url = `${window.location.origin}${window.location.pathname}?task=${task.id}`;
    void navigator.clipboard
      .writeText(url)
      .then(() => {
        setLinkCopied(true);
        window.setTimeout(() => setLinkCopied(false), 1500);
      })
      .catch(() => toast("Could not copy link"));
  }

  function stripImages(html: string): string {
    if (!html) return html;
    if (typeof document === "undefined")
      return html.replace(/<img[^>]*>/gi, "");
    const div = document.createElement("div");
    div.innerHTML = html;
    div.querySelectorAll("img").forEach((el) => el.remove());
    div.querySelectorAll("p").forEach((p) => {
      if (!p.textContent?.trim() && p.children.length === 0) p.remove();
    });
    return div.innerHTML;
  }

  useEffect(() => {
    if (!open) {
      setExpanded(false);
      setIsClamped(false);
      return;
    }
    let ro: ResizeObserver | undefined;
    // rAF lets the dialog finish its enter transition before we measure
    const id = requestAnimationFrame(() => {
      const el = descRef.current;
      if (!el) return;
      const check = () => setIsClamped(el.scrollHeight > 245);
      ro = new ResizeObserver(check);
      ro.observe(el);
      check();
    });
    return () => {
      cancelAnimationFrame(id);
      ro?.disconnect();
    };
  }, [open, taskId, displayTask?.descriptionHtml, displayTask?.description]);

  const descriptionHtml =
    (displayTask as any)?.descriptionHtml ??
    (displayTask?.description ? `<p>${displayTask.description}</p>` : "");
  const plainDescription = displayTask ? htmlToText(descriptionHtml) : "";
  const hasDescription = Boolean(plainDescription);
  const descriptionWithoutImages = useMemo(
    () => stripImages(descriptionHtml),
    [descriptionHtml],
  );

  if (!displayTask) return null;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={cn(DIALOG_BACKDROP, "z-50")} />
        <Dialog.Popup className={cn("fixed inset-y-0 right-0 z-50 flex w-[min(960px,100vw)] flex-col bg-white shadow-xl outline-none", DRAWER_POPUP_MOTION)}>
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row overflow-hidden">
            {/* Left: Task detail */}
            <div className="flex flex-1 flex-col overflow-y-auto px-6 py-6 no-scrollbar">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  {onToggleComplete ? (
                    <TaskCompleteToggle
                      done={isDone}
                      taskTitle={displayTask.title}
                      variant="labelled"
                      onToggle={() => onToggleComplete(displayTask)}
                    />
                  ) : null}
                  <PriorityBadge priority={displayTask.priority} />

                  {task && (
                    <Badge
                      onClick={copyTaskLink}
                      className="flex h-6 items-center gap-1.5 rounded-full border-[0.2px] border-border bg-black-50 px-2.5 text-caption-m font-semibold text-grey-450 hover:bg-[#F6F6F6] cursor-pointer"
                    >
                      <svg
                        className="size-3.5 shrink-0"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M10 13a5 5 0 0 0 7.07 0l1.93-1.93a5 5 0 0 0-7.07-7.07L10.5 5.5" />
                        <path d="M14 11a5 5 0 0 0-7.07 0L5 12.93a5 5 0 0 0 7.07 7.07L13.5 18.5" />
                      </svg>
                      {linkCopied ? "Link copied" : "Copy Link"}
                    </Badge>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="flex size-7 shrink-0 items-center justify-center rounded-full text-[#9CA3AF] hover:bg-[#F6F6F6] hover:text-[#1E1E1E]"
                  aria-label="Close"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
              <Dialog.Title className={cn(DIALOG_TITLE, "mt-2")}>
                {displayTask.title}
              </Dialog.Title>
              {(displayTask as any).createdByName && (
                <p className="mt-1 text-caption-m text-grey-450">
                  Created by{" "}
                  <span className="font-medium italic text-black-500 underline decoration-grey-450 underline-offset-2">
                    {(displayTask as any).createdByName}
                  </span>
                </p>
              )}
              {displayTask.assignees?.[0] &&
                !(displayTask as any).createdByName && (
                  <p className="mt-1 text-xs text-[#9CA3AF]">
                    Created by{" "}
                    <span className="font-medium text-[#1E1E1E]">
                      {displayTask.assignees[0]!.name}
                    </span>
                  </p>
                )}

              {/* Description - Figma exact */}
              <div className="mt-6 border border-[#EBEBEB] bg-white p-4">
                <p className="text-caption-l font-bold text-black-500">
                  Description
                </p>
                {hasDescription ? (
                  <>
                    <div
                      ref={descRef}
                      className={cn(
                        "prose prose-sm mt-2 max-w-none text-caption-l text-black-500 prose-p:my-1 prose-strong:font-semibold prose-strong:text-[#1E1E1E] prose-em:italic prose-a:text-[#004DE7] prose-a:underline prose-s:line-through prose-ul:list-disc prose-ul:pl-5 prose-ol:list-decimal prose-ol:pl-5 prose-li:my-0.5",
                        !expanded && "h-[245px] overflow-hidden",
                      )}
                      dangerouslySetInnerHTML={{
                        __html: descriptionWithoutImages,
                      }}
                    />
                    {(isClamped || expanded) && (
                      <Button
                        type="button"
                        size="md"
                        onClick={() => setExpanded((v) => !v)}
                        className="mt-3 flex w-full bg-primary-50 py-2.5 text-caption-m font-semibold !text-primary hover:bg-primary-100"
                      >
                        {expanded ? "Show Less" : "View Full"}
                      </Button>
                    )}
                  </>
                ) : (
                  <p className="mt-3 py-4 text-center text-sm text-[#9CA3AF]">
                    No description
                  </p>
                )}
              </div>

              <div className="mt-4">
                <TaskImageGallery
                  descriptionHtml={descriptionHtml}
                  projectId={projectId}
                  readOnly
                />
              </div>

              {/* Labels */}
              {displayTask.labels && displayTask.labels.length > 0 && (
                <div className="mt-6">
                  <p className="text-[13px] font-medium text-[#1E1E1E]">
                    Labels
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {displayTask.labels.map((label) => (
                      <Badge
                        key={label}
                        className="inline-flex h-6 rounded-full bg-grey-50 px-2.5 text-caption-m font-semibold text-grey-450"
                      >
                        {label}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Assigned to */}
              <div className="mt-6">
                <p className="text-[13px] font-medium text-[#1E1E1E]">
                  Assigned to
                </p>
                <div className="mt-2 flex items-center gap-1">
                  {displayTask.assignees && displayTask.assignees.length > 0 ? (
                    <>
                      <div className="flex gap-1">
                        {displayTask.assignees.slice(0, 3).map((a) => (
                          <Avatar
                            key={`${a.kind}:${a.id}`}
                            name={a.name}
                            size="sm"
                            className="size-8 ring-2 ring-white bg-primary !text-white text-caption-l"
                          />
                        ))}
                      </div>
                      {displayTask.assignees.length > 3 && (
                        <span className="flex size-8 items-center justify-center rounded-full bg-[#E5E5E5] text-caption-l font-semibold text-black-500 ring-1 ring-white">
                          +{displayTask.assignees.length - 3}
                        </span>
                      )}
                    </>
                  ) : displayTask.assigneeName ? (
                    <Avatar name={displayTask.assigneeName} size="sm" />
                  ) : (
                    <span className="text-xs text-[#9CA3AF]">Unassigned</span>
                  )}
                </div>
              </div>

              {/* Due date: set on the form and shown on the card, so the detail shows it too. */}
              <div className="mt-6">
                <p className="text-[13px] font-medium text-[#1E1E1E]">Due date</p>
                <p className={cn("mt-2 text-sm", displayTask.dueDate ? "text-[#1E1E1E]" : "text-xs text-[#9CA3AF]")}>
                  {displayTask.dueDate ? formatLongDate(displayTask.dueDate) : "No due date"}
                </p>
              </div>
            </div>

            <TaskCommentsPanel
              projectId={projectId}
              taskId={taskId}
              comments={detail?.comments ?? null}
            />
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
