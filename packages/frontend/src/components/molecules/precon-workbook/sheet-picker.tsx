import { Popover } from "@base-ui/react/popover";
import { Trash2 } from "lucide-react";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { cn } from "@/lib/utils";
import type { WorkbookLayout } from "@/api/workbook-types";

const TRIGGER = "[data-sheet-picker-trigger]";

interface Props {
  layout: WorkbookLayout;
  activeSheetId: string | null;
  onSelect: (sheetId: string) => void;
  onDelete: (sheetId: string) => void;
  onClose: () => void;
}

/**
 * Every worksheet in one reachable list.
 *
 * The engine's own tab strip is the primary way through the workbook, but it
 * runs out of room long before the worksheets do — and at 375px it runs out
 * immediately. This is the guarantee that a bill is always reachable, mirroring
 * the viewer's `tool-picker.tsx`: a panel that grows out of the Sheets button,
 * with no dimmed backdrop. Escape or a click elsewhere closes it. The rows do
 * not animate one by one; the panel carries them.
 *
 * It shows `label` — the bill's title as it reads now — and never `name`, which
 * is the pinned string cross-sheet formulas spell.
 */
export function SheetPicker({ layout, activeSheetId, onSelect, onDelete, onClose }: Props) {
  return (
    <Popover.Root
      open
      onOpenChange={(open, details) => {
        if (open) return;
        // A press on the Sheets button is left to the button, which toggles the list itself.
        const target = (details as { event?: Event } | undefined)?.event?.target;
        if (target instanceof Element && target.closest(TRIGGER)) return;
        onClose();
      }}
    >
      <Popover.Portal>
        <Popover.Positioner anchor={() => document.querySelector(TRIGGER)} side="bottom" align="start" sideOffset={6} collisionPadding={8} className="z-50">
          <Popover.Popup
            aria-label="All worksheets"
            data-sheet-picker="true"
            className={cn(
              "max-h-[var(--available-height)] w-[min(24rem,calc(100vw-1rem))] overflow-y-auto border border-line bg-surface shadow-drawer outline-none",
              "origin-[var(--transform-origin)] transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
              "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
              "data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[ending-style]:duration-100",
              "motion-reduce:transition-none",
            )}
          >
            <p className="border-b border-line px-3 py-2 text-caption-m font-semibold text-ink-muted">All worksheets</p>
            <a
              href="/third-party-notices.txt"
              target="_blank"
              rel="noreferrer"
              className="block border-b border-line-hair px-3 py-1.5 text-caption-m text-ink-muted outline-none hover:text-primary-600 focus-visible:ring-2 focus-visible:ring-gray-900/10"
            >
              Third-party licences
            </a>
            <ul>
              {layout.sheets.map((sheet) => (
                <li key={sheet.sheetId} className="flex items-center gap-2 border-b border-line-hair last:border-b-0">
                  <button
                    type="button"
                    className={cn(
                      "flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left text-caption-l outline-none",
                      sheet.sheetId === activeSheetId ? "bg-primary-50 font-semibold text-primary-700" : "text-ink",
                      "hover:bg-grey-50 focus-visible:ring-2 focus-visible:ring-gray-900/10",
                    )}
                    onClick={() => {
                      onSelect(sheet.sheetId);
                      onClose();
                    }}
                  >
                    <span className="truncate">{sheet.label}</span>
                    {sheet.kind !== "scratch" ? (
                      <Badge size="sm" tone="info">
                        {sheet.kind === "summary" ? "Summary" : "Bill"}
                      </Badge>
                    ) : null}
                  </button>
                  {sheet.kind === "scratch" ? (
                    <Button
                      size="sm"
                      variant="danger"
                      className="mr-1 h-7 w-7 shrink-0 px-0"
                      title={`Delete ${sheet.label}`}
                      aria-label={`Delete ${sheet.label}`}
                      onClick={() => onDelete(sheet.sheetId)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
SheetPicker.displayName = "SheetPicker";
