import { ChevronRightIcon, PandaMarkIcon } from "./icons";

export function PandaAiHeader({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex shrink-0 items-center justify-between border-b border-[#EBEBEB] bg-white px-4 py-2.5">
      <div className="flex items-center gap-3">
        <div className="flex size-8 items-center justify-center bg-primary-50 text-primary-500">
          <PandaMarkIcon className="h-5 w-auto" />
        </div>
        <div>
          <h2 className="text-caption-l font-semibold text-black-500">Panda AI</h2>
          <p className="text-xs font-medium text-grey-450">Project assistant</p>
        </div>
      </div>
      <button
        onClick={onClose}
        type="button"
        data-testid="panda-ai-collapse"
        aria-label="Close Panda AI"
        className="flex size-8 items-center justify-center text-grey-450 outline-none transition-colors hover:bg-[#F5F5F5] hover:text-black-500 focus-visible:ring-2 focus-visible:ring-gray-900/10"
      >
        <ChevronRightIcon className="size-5" />
      </button>
    </div>
  );
}
