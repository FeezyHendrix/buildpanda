import { ReactSVG } from "react-svg";
import { icons2 } from "@/assets/icons2/icon2";
import { TextInput } from "@/components/atoms/text-input";
import { cn } from "@/lib/utils";

interface ListFilterBarProps<T extends string> {
  search: string;
  onSearchChange: (value: string) => void;
  searchLabel: string;
  items: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  filterLabel: string;
}

/** Search on the left, status pills on the right. The Build stages toolbar is the reference. */
function ListFilterBar<T extends string>({
  search,
  onSearchChange,
  searchLabel,
  items,
  value,
  onChange,
  filterLabel,
}: ListFilterBarProps<T>) {
  return (
    <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="relative w-full max-w-[360px]">
        <ReactSVG
          src={icons2.search}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 shrink-0 [&_svg]:size-[18px]"
        />
        <TextInput
          type="search"
          placeholder={searchLabel}
          value={search}
          onChange={onSearchChange}
          aria-label={searchLabel}
          className="h-10 w-full indent-8"
        />
      </div>
      <div role="group" aria-label={filterLabel} className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {items.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={value === item.value}
            onClick={() => onChange(item.value)}
            className={cn(
              "whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-medium transition-colors",
              value === item.value
                ? "border-[#111827] bg-[#111827] text-white"
                : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

ListFilterBar.displayName = "ListFilterBar";

export { ListFilterBar, type ListFilterBarProps };
