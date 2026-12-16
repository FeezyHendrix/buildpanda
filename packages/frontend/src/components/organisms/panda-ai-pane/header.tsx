import { ChevronRightIcon, PandaMarkIcon } from "./icons";

const ICON_BUTTON =
  "flex h-8 items-center justify-center outline-none transition-colors hover:bg-[#F5F5F5] hover:text-black-500 focus-visible:ring-2 focus-visible:ring-gray-900/10";

export function PandaAiHeader({
  projectName,
  onClose,
  onReset,
}: {
  projectName: string;
  onClose: () => void;
  /** Present once there is a conversation to clear. */
  onReset?: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-[#EBEBEB] bg-white px-4 py-2.5">
      <div className="flex size-8 shrink-0 items-center justify-center bg-primary-50 text-primary-500">
        <PandaMarkIcon className="h-5 w-auto" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-caption-l font-semibold text-black-500">Panda AI</h2>
        <p className="truncate text-xs font-medium text-grey-450">{projectName}</p>
      </div>
      {onReset ? (
        <button type="button" onClick={onReset} className={`${ICON_BUTTON} px-2.5 text-xs font-semibold text-black-500`}>
          New chat
        </button>
      ) : null}
      <button
        type="button"
        onClick={onClose}
        data-testid="panda-ai-collapse"
        aria-label="Close Panda AI"
        className={`${ICON_BUTTON} w-8 text-grey-450`}
      >
        <ChevronRightIcon className="size-5" />
      </button>
    </div>
  );
}
