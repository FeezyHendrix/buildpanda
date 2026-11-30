import type { BuildingPhase } from "@/api/building-phases";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/atoms/confirm-dialog";

import { cn } from "@/lib/utils";
import { type Stage } from "@/lib/project-types";

import { ReactSVG } from "react-svg";
import { icons2 } from "@/assets/icons2/icon2";

import { formatDate, StatusBadge } from "./stage-presentation";
import { EditStageDrawer } from "./edit-stage-drawer";
import { StageRowMenu } from "./stage-row-menu";
export function StageRow({
  phases,
  stage,
  index,
  total,
  canManage,
  onMove,
  onUpdate,
  onDelete,
}: {
  stage: Stage;
  phases: BuildingPhase[];
  index: number;
  total: number;
  canManage: boolean;
  onMove: (index: number, dir: -1 | 1) => void;
  onUpdate: (values: any) => void;
  onDelete: () => void;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [inlineEditing, setInlineEditing] = useState(false);
  const [inlineValue, setInlineValue] = useState(stage.name);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    setInlineValue(stage.name);
  }, [stage.name]);

  function commitInline() {
    const v = inlineValue.trim();
    if (!v || v === stage.name) {
      setInlineEditing(false);
      setInlineValue(stage.name);
      return;
    }
    onUpdate({
      name: v,
      status: stage.status,
      startDate: stage.startDate,
      endDate: stage.endDate,
      progressPercent: stage.progressPercent,
    });
    setInlineEditing(false);
  }

  // Same handle icon/position as the Figma — dragging it swaps this row with
  // its immediate neighbor in the drop direction, one step per drop. onMove
  // only supports a single adjacent swap (see `move` in the parent), so we
  // deliberately don't try to walk a multi-position reorder here: calling it
  // repeatedly in one synchronous drop handler would all read the same stale
  // `stages` snapshot and produce a wrong order.
  function handleDragStart(e: React.DragEvent<HTMLTableRowElement>): void {
    if (!canManage) return;
    e.dataTransfer.setData("text/plain", String(index));
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragOver(e: React.DragEvent<HTMLTableRowElement>): void {
    if (!canManage) return;
    e.preventDefault();
    setDragOver(true);
  }

  function handleDrop(e: React.DragEvent<HTMLTableRowElement>): void {
    e.preventDefault();
    setDragOver(false);
    if (!canManage) return;
    const fromIndex = Number(e.dataTransfer.getData("text/plain"));
    if (Number.isNaN(fromIndex) || fromIndex === index) return;
    onMove(fromIndex, fromIndex < index ? 1 : -1);
  }

  return (
    <>
      <tr
        className={cn("group hover:bg-[#FAFAFA]", dragOver && "bg-[#EEF3FF]")}
        draggable={canManage}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        <td className="px-2 py-3">
          <button
            type="button"
            aria-label="Drag handle"
            disabled={!canManage || total <= 1}
            title={canManage && total > 1 ? "Drag to reorder" : undefined}
            className={cn(
              "flex size-6 items-center justify-center text-[#9CA3AF]",
              canManage && total > 1
                ? "cursor-grab hover:text-[#111827] active:cursor-grabbing"
                : "cursor-default opacity-40",
            )}
          >
            <ReactSVG src={icons2.reorder} />
          </button>
        </td>
        <td className="px-3 py-3">
          {inlineEditing ? (
            <input
              autoFocus
              value={inlineValue}
              onChange={(e) => setInlineValue(e.target.value)}
              onBlur={commitInline}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitInline();
                if (e.key === "Escape") {
                  setInlineEditing(false);
                  setInlineValue(stage.name);
                }
              }}
              className="h-8 w-full border border-[#EBEBEB] bg-white px-2 text-sm text-[#111827] outline-none focus:border-[#111827]"
            />
          ) : (
            <span className="text-sm font-medium text-[#111827]">
              {stage.name}
            </span>
          )}
        </td>
        <td className="px-3 py-3">
          <StatusBadge status={stage.status} />
        </td>
        <td className="whitespace-nowrap px-3 py-3 text-sm text-[#6B7280]">
          {formatDate(stage.startDate)}
        </td>
        <td className="whitespace-nowrap px-3 py-3 text-sm text-[#6B7280]">
          {formatDate(stage.endDate)}
        </td>
        <td className="px-3 py-3">
          <span className="text-sm font-medium text-[#111827]">
            {stage.progressPercent}%
          </span>
        </td>
        <td className="px-2 py-3">
          {canManage && (
            <StageRowMenu
              onEdit={() => setEditOpen(true)}
              onInlineEdit={() => setInlineEditing(true)}
              onDelete={() => setDeleteOpen(true)}
            />
          )}
        </td>
      </tr>

      <EditStageDrawer
        phases={phases}
        open={editOpen}
        onOpenChange={setEditOpen}
        stage={stage}
        onSubmit={(values) => {
          onUpdate(values);
          setEditOpen(false);
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={onDelete}
        title="Delete stage"
        description="This removes the stage from the build plan. This action cannot be undone."
        confirmLabel="Delete"
        variant="danger"
      />
    </>
  );
}

