import { ChevronRightIcon } from "./icons";
import { SUGGESTIONS } from "./constants";

export function SuggestionChips({ onSelect }: { onSelect: (suggestion: string) => void }) {
  return (
    <div className="flex h-full flex-col justify-end">
      <div className="mb-4 space-y-1">
        <h3 className="text-body-s font-semibold text-black-500">How can I help?</h3>
        <p className="text-caption-l text-grey-450 text-pretty">
          I can analyze schedules, read daily logs, identify risks, and guide you through the project.
        </p>
      </div>
      <div className="flex flex-col divide-y divide-[#EBEBEB] border-[0.5px] border-[#EBEBEB] bg-white">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSelect(suggestion)}
            className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-caption-l font-medium text-black-500 outline-none transition-colors hover:bg-[#F9FAFB] focus-visible:bg-[#F9FAFB]"
          >
            {suggestion}
            <ChevronRightIcon className="size-4 shrink-0 text-grey-450" />
          </button>
        ))}
      </div>
    </div>
  );
}
