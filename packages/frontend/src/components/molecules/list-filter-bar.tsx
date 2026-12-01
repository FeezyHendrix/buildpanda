import { ReactSVG } from "react-svg";
import { icons2 } from "@/assets/icons2/icon2";
import { TextInput } from "@/components/atoms/text-input";
import { cn } from "@/lib/utils";

// The Build stages toolbar is the reference for every list page: a plain
// search field on the left and dark status pills on the right.

interface ListSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel?: string;
}

function ListSearch({ value, onChange, placeholder, ariaLabel = placeholder }: ListSearchProps) {
  return (
    <div className="relative w-full max-w-[360px]">
      <ReactSVG
        src={icons2.search}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 shrink-0 [&_svg]:size-[18px]"
      />
      <TextInput
        type="search"
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        aria-label={ariaLabel}
        className="h-10 w-full indent-8"
      />
    </div>
  );
}

interface FilterPillsProps<T extends string> {
  items: readonly { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

function FilterPills<T extends string>({ items, value, onChange, ariaLabel, className }: FilterPillsProps<T>) {
  return (
    <div role="group" aria-label={ariaLabel} className={cn("flex max-w-full items-center gap-2 overflow-x-auto no-scrollbar", className)}>
      {items.map((item) => {
        const selected = value === item.value;
        return (
          <button
            key={item.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(item.value)}
            className={cn(
              "whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-medium transition-colors",
              selected
                ? "border-[#111827] bg-[#111827] text-white"
                : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]",
            )}
          >
            {item.label}
            {item.count !== undefined ? (
              <span className={cn("ml-1.5 tabular-nums", selected ? "text-white/70" : "text-[#6B7280]")}>{item.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

interface ListFilterBarProps<T extends string> extends Omit<FilterPillsProps<T>, "ariaLabel" | "className"> {
  search: string;
  onSearchChange: (value: string) => void;
  searchLabel: string;
  filterLabel: string;
}

function ListFilterBar<T extends string>({ search, onSearchChange, searchLabel, filterLabel, ...pills }: ListFilterBarProps<T>) {
  return (
    <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <ListSearch value={search} onChange={onSearchChange} placeholder={searchLabel} />
      <FilterPills {...pills} ariaLabel={filterLabel} />
    </div>
  );
}

ListSearch.displayName = "ListSearch";
FilterPills.displayName = "FilterPills";
ListFilterBar.displayName = "ListFilterBar";

export { FilterPills, ListFilterBar, ListSearch };
