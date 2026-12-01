import type { KeyboardEvent } from "react";
import { SendIcon, SquareIcon } from "./icons";

export function InputBar({
  input,
  setInput,
  streaming,
  onSend,
  onStop,
  onReset,
  hasMessages,
  error,
}: {
  input: string;
  setInput: (value: string) => void;
  streaming: boolean;
  onSend: () => void;
  onStop: () => void;
  onReset: () => void;
  hasMessages: boolean;
  error: string | null;
}) {
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <div className="shrink-0 border-t border-[#EBEBEB] bg-white p-4">
      {error && (
        <div role="alert" className="mb-3 bg-negative-50 px-3 py-2 text-xs text-negative-600">
          {error}
        </div>
      )}

      <div className="relative flex items-end border border-[#EBEBEB] bg-white transition-colors focus-within:border-[#111827]">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Panda AI"
          aria-label="Ask Panda AI"
          className="max-h-32 min-h-[44px] w-full resize-none bg-transparent py-3 pl-3 pr-12 text-caption-l text-black-500 outline-none placeholder:text-grey-450 no-scrollbar"
          rows={1}
        />
        <div className="absolute bottom-1.5 right-1.5">
          {streaming ? (
            <button
              type="button"
              onClick={onStop}
              className="flex size-8 items-center justify-center bg-[#111827] text-white transition-[background-color,scale] hover:bg-black active:scale-[0.97]"
              aria-label="Stop generating"
            >
              <SquareIcon className="size-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={!input.trim()}
              aria-label="Send"
              className="flex size-8 items-center justify-center bg-primary-500 text-white transition-[background-color,scale] hover:bg-primary-600 active:scale-[0.97] disabled:opacity-40 disabled:hover:bg-primary-500 disabled:active:scale-100"
            >
              <SendIcon className="ml-0.5 size-4" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between">
        <span className="text-xs text-grey-450">
          AI can make mistakes. Verify important info.
        </span>
        {hasMessages && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-semibold text-black-500 underline-offset-2 hover:underline"
          >
            New chat
          </button>
        )}
      </div>
    </div>
  );
}
