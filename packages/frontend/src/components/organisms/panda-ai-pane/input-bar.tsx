import { useEffect, type KeyboardEvent, type RefObject } from "react";
import { SendIcon, SquareIcon } from "./icons";

const ACTION =
  "flex size-8 items-center justify-center text-white outline-none transition-[background-color,scale] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-gray-900/20";

export function InputBar({
  input,
  setInput,
  streaming,
  onSend,
  onStop,
  error,
  inputRef,
}: {
  input: string;
  setInput: (value: string) => void;
  streaming: boolean;
  onSend: () => void;
  onStop: () => void;
  error: string | null;
  inputRef: RefObject<HTMLTextAreaElement | null>;
}) {
  // Grow with the question, up to the max height set on the textarea.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [input, inputRef]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <div className="shrink-0 bg-white px-4 pb-4">
      {error ? (
        <div role="alert" className="mb-3 bg-negative-50 px-3 py-2 text-xs text-negative-600">
          {error}
        </div>
      ) : null}

      <div className="flex items-end gap-2 border border-[#EBEBEB] bg-white p-1.5 transition-colors focus-within:border-[#111827]">
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask about this project"
          aria-label="Ask Panda AI"
          className="max-h-32 min-h-8 w-full resize-none bg-transparent px-1.5 py-1.5 text-caption-l text-black-500 outline-none placeholder:text-grey-450 no-scrollbar"
          rows={1}
        />
        {streaming ? (
          <button type="button" onClick={onStop} aria-label="Stop generating" className={`${ACTION} shrink-0 bg-[#111827] hover:bg-black`}>
            <SquareIcon className="size-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onSend}
            disabled={!input.trim()}
            aria-label="Send"
            className={`${ACTION} shrink-0 bg-primary-500 hover:bg-primary-600 disabled:bg-[#EBEBEB] disabled:text-grey-450 disabled:active:scale-100`}
          >
            <SendIcon className="ml-0.5 size-4" />
          </button>
        )}
      </div>

      <p className="mt-2 text-xs text-grey-450">Panda AI can make mistakes. Check important figures against the record.</p>
    </div>
  );
}
