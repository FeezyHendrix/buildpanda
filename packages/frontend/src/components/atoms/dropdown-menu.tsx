import { Menu } from "@base-ui/react/menu";
import { cn } from "@/lib/utils";

// Thin styled wrapper over @base-ui/react/menu.
// No rounded corners — per design spec.

interface DropdownMenuItemProps {
  children: React.ReactNode;
  onSelect?: () => void;
  tone?: "default" | "danger";
  className?: string;
  disabled?: boolean;
}

function DropdownMenuItem({ children, onSelect, tone = "default", className, disabled }: DropdownMenuItemProps) {
  return (
    <Menu.Item
      disabled={disabled}
      className={cn(
        "flex w-full cursor-pointer items-center gap-2 px-4 py-2 text-caption-m outline-none bg-white",
        "transition-colors data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40",
        tone === "danger"
          ? "text-[#C10007] hover:bg-[#FEF2F2] data-[highlighted]:bg-[#FEF2F2]"
          : "text-[#1E1E1E] hover:bg-[#F5F5F5] data-[highlighted]:bg-[#F5F5F5]",
        className,
      )}
      onClick={onSelect}
    >
      {children}
    </Menu.Item>
  );
}

/** A menu item that switches something on or off and keeps the menu open, so several can be set in one go. */
function DropdownMenuCheckboxItem({ children, checked, onCheckedChange }: { children: React.ReactNode; checked: boolean; onCheckedChange(checked: boolean): void }) {
  return (
    <Menu.CheckboxItem
      checked={checked}
      onCheckedChange={onCheckedChange}
      closeOnClick={false}
      className="flex w-full cursor-pointer items-center gap-2 bg-white px-4 py-2 text-caption-m text-[#1E1E1E] outline-none transition-colors hover:bg-[#F5F5F5] data-[highlighted]:bg-[#F5F5F5]"
    >
      <span className="flex size-4 items-center justify-center">
        <Menu.CheckboxItemIndicator className="flex">
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" /></svg>
        </Menu.CheckboxItemIndicator>
      </span>
      {children}
    </Menu.CheckboxItem>
  );
}

/** A small heading over a group of menu items. */
function DropdownMenuLabel({ children }: { children: React.ReactNode }) {
  return <div className="px-4 pb-0.5 pt-1.5 text-caption-m font-semibold text-grey-450">{children}</div>;
}

function DropdownMenuSeparator({ className }: { className?: string }) {
  return <div className={cn("my-1 h-px bg-[#EBEBEB]", className)} role="separator" />;
}

function DropdownMenuContent({
  children,
  className,
  align = "end",
  side = "bottom",
  sideOffset = 6,
}: {
  children: React.ReactNode;
  className?: string;
  align?: "start" | "end" | "center";
  /** Which edge of the trigger the menu opens from; `top` for a trigger pinned to the bottom of a sheet. */
  side?: "top" | "bottom";
  sideOffset?: number;
}) {
  return (
    <Menu.Portal>
      <Menu.Positioner side={side} align={align} sideOffset={sideOffset} className="z-50">
        <Menu.Popup
          className={cn(
            "flex flex-col gap-2 z-50 min-w-[160px] overflow-hidden border border-[#EBEBEB] bg-grey-50 p-1 shadow-xl",
            // grows from its trigger: quick in on a strong ease-out, quicker out
            "origin-[var(--transform-origin)] transition-[scale,opacity] duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
            "data-[ending-style]:scale-[0.96] data-[ending-style]:opacity-0 data-[ending-style]:duration-[120ms]",
            "data-[starting-style]:scale-[0.96] data-[starting-style]:opacity-0",
            className,
          )}
        >
          {children}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function DropdownMenuTrigger({
  children,
  className,
  render,
}: {
  children?: React.ReactNode;
  className?: string;
  /**
   * Renders the trigger *as* this element instead of wrapping it. Pass it
   * whenever the trigger is itself a button — Menu.Trigger renders a <button>,
   * so nesting one inside produces invalid HTML that React rejects at runtime.
   */
  render?: React.ReactElement<Record<string, unknown>>;
}) {
  return (
    <Menu.Trigger className={cn("outline-none", className)} render={render}>
      {children}
    </Menu.Trigger>
  );
}

function DropdownMenu({ children }: { children: React.ReactNode }) {
  return <Menu.Root>{children}</Menu.Root>;
}

DropdownMenu.displayName = "DropdownMenu";

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
};
