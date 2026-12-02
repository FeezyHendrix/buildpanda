import { useState } from "react";
import { Eye, EyeOff, Layers, MessageSquare, Pencil, Ruler } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/atoms/button";

// One sheet carries two kinds of work: measurements that became bill lines,
// and markup that says something about the drawing. Someone reading a plan
// wants the markup without the take-off underneath it, and an estimator wants
// the reverse, so each layer turns off on its own.

export const SHEET_LAYERS = ["measurements", "ink", "comments"] as const;
export type SheetLayer = (typeof SHEET_LAYERS)[number];

export type LayerVisibility = Record<SheetLayer, boolean>;

export const ALL_LAYERS_VISIBLE: LayerVisibility = { measurements: true, ink: true, comments: true };

const LAYER_META: { key: SheetLayer; label: string; Icon: typeof Ruler }[] = [
  { key: "measurements", label: "Measurements", Icon: Ruler },
  { key: "ink", label: "Pen", Icon: Pencil },
  { key: "comments", label: "Comments", Icon: MessageSquare },
];

/** Show or hide each layer on the sheet. Counts say what is being hidden. */
export function LayerToggles({
  layers,
  counts,
  onToggle,
}: {
  layers: LayerVisibility;
  counts: Record<SheetLayer, number>;
  onToggle: (layer: SheetLayer) => void;
}) {
  // closed by default: three switches are not worth a corner of the drawing
  const [open, setOpen] = useState(false);
  const hidden = SHEET_LAYERS.filter((key) => !layers[key]).length;
  return (
    <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-1">
      <button
        type="button"
        aria-expanded={open}
        aria-label={hidden > 0 ? `Layers, ${hidden} hidden` : "Layers"}
        title="Show or hide measurements, pen and comments"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex h-8 items-center gap-1.5 rounded-none border border-line bg-white px-2 text-caption-m font-medium shadow-sm hover:bg-grey-50",
          hidden > 0 ? "text-primary-700" : "text-ink-subtle",
        )}
      >
        <Layers size={14} aria-hidden="true" />
        {hidden > 0 ? `${hidden} hidden` : null}
      </button>
      {open ? (
    <div className="flex flex-col gap-0.5 rounded-none border border-line bg-white p-1 shadow-sm">
      {LAYER_META.map(({ key, label, Icon }) => {
        const on = layers[key];
        const count = counts[key];
        return (
          <Button
            key={key}
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onToggle(key)}
            aria-pressed={on}
            title={`${on ? "Hide" : "Show"} ${label.toLowerCase()}${count ? ` (${count})` : ""}`}
            className={cn(
              "justify-start gap-1.5 px-2 font-medium transition-colors",
              on ? "text-ink-subtle" : "text-black-300",
            )}
          >
            <Icon size={13} aria-hidden="true" />
            <span className="min-w-14 text-left">{label}</span>
            <span className="tabular-nums text-black-300">{count || ""}</span>
            {on ? <Eye size={12} aria-hidden="true" /> : <EyeOff size={12} aria-hidden="true" />}
          </Button>
        );
      })}
    </div>
      ) : null}
    </div>
  );
}

LayerToggles.displayName = "LayerToggles";
