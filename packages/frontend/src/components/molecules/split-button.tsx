import { Menu } from "@base-ui/react/menu";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/atoms/button";
import { DropdownMenuContent, DropdownMenuItem } from "@/components/atoms/dropdown-menu";
import { PlusIcon } from "@/components/atoms/project-nav-icons";
import { Spinner } from "@/components/atoms/spinner";
import { cn } from "@/lib/utils";

interface SplitButtonItem {
  label: string;
  /** One line on what the action does, under the label. */
  description?: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
}

interface SplitButtonProps {
  /** The action most people come to the page for: one click, always visible. */
  label: string;
  onClick: () => void;
  /** Replaces the plus, for a main action that does not create something. */
  icon?: ReactNode;
  loading?: boolean;
  /** The other page actions, in the menu behind the arrow. Leave out the ones the person may not do. */
  items: SplitButtonItem[];
  /** Names the arrow for a screen reader, e.g. "More material actions". */
  menuLabel: string;
  /** A menu action is running. */
  busy?: boolean;
  /** `md` is the 36px button used beside page tabs; `lg` is the 48px page-header button. */
  size?: "md" | "lg";
  className?: string;
}

const SIZE = {
  md: { button: "h-[36px] gap-[8px] px-[16px] text-[14px] font-semibold", arrow: "w-[36px]" },
  lg: { button: "", arrow: "w-12 lg:w-10" },
} as const;

/**
 * One button for a page with several header actions. The main action stays a
 * single click; the rest sit in a menu behind the arrow, so a header never
 * grows a row of competing buttons.
 */
function SplitButton({ label, onClick, icon, loading = false, items, menuLabel, busy = false, size = "lg", className }: SplitButtonProps) {
  const main = (
    <Button variant="primary" size={size} loading={loading} onClick={onClick} className={cn(SIZE[size].button, items.length === 0 && className)}>
      {icon ?? <PlusIcon className="size-4" />}
      {label}
    </Button>
  );
  if (items.length === 0) return main;

  return (
    <div className={cn("inline-flex", className)}>
      {main}
      <Menu.Root>
        <Menu.Trigger
          aria-label={menuLabel}
          // the pointer resting on the arrow is enough; a click or the keyboard still works
          openOnHover
          delay={80}
          closeDelay={120}
          className={cn(
            "group flex shrink-0 items-center justify-center border-l border-white/25 bg-[#004DE7] text-white outline-none",
            "transition-colors hover:bg-[#053DAB] focus-visible:ring-2 focus-visible:ring-[#004DE7]/40 focus-visible:ring-offset-1 data-[popup-open]:bg-[#053DAB]",
            SIZE[size].arrow,
          )}
        >
          {busy ? (
            <Spinner size="xs" tone="current" />
          ) : (
            <ChevronDown
              aria-hidden="true"
              className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-data-[popup-open]:rotate-180 motion-reduce:transition-none"
            />
          )}
        </Menu.Trigger>
        <DropdownMenuContent align="end" className="w-[280px] gap-1">
          {items.map((item) => (
            <DropdownMenuItem key={item.label} onSelect={item.onSelect} disabled={item.disabled || busy} className="items-start gap-3 px-3 py-2.5">
              {item.icon ? <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-grey-450 [&_svg]:size-4">{item.icon}</span> : null}
              <span className="min-w-0">
                <span className="block text-caption-l font-semibold text-black-500">{item.label}</span>
                {item.description ? <span className="block text-xs text-grey-450 text-pretty">{item.description}</span> : null}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </Menu.Root>
    </div>
  );
}

SplitButton.displayName = "SplitButton";

export { SplitButton, type SplitButtonItem, type SplitButtonProps };
