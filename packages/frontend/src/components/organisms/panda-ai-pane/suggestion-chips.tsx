import { ChevronRightIcon } from "./icons";
import { SUGGESTIONS } from "./constants";

/** The start of a conversation: what the assistant can read, and four questions worth asking. */
export function SuggestionChips({ onSelect }: { onSelect: (suggestion: string) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-body-s font-semibold text-black-500 text-balance">Ask about this project</h3>
        <p className="mt-1 text-caption-l text-grey-450 text-pretty">
          Panda AI reads the programme, daily logs, risks, finances and documents, and can take you to any page.
        </p>
      </div>
      <div className="flex flex-col divide-y divide-[#EBEBEB] border-[0.5px] border-[#EBEBEB] bg-white">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSelect(suggestion)}
            className="group flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-caption-l font-medium text-black-500 outline-none transition-colors hover:bg-[#F9FAFB] focus-visible:bg-[#F9FAFB]"
          >
            {suggestion}
            <ChevronRightIcon className="size-4 shrink-0 text-grey-450 transition-colors group-hover:text-black-500" />
          </button>
        ))}
      </div>
    </div>
  );
}
