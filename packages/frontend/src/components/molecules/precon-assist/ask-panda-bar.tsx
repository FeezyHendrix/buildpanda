import { useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  /** Sends the request to Panda AI, which answers with a plan to review before anything changes. */
  onAsk: (text: string) => void;
  /** Requests that fit this take-off, offered while the bar has focus. */
  starters: readonly string[];
  placeholder: string;
  className?: string;
  /** Nothing can be asked yet (no measurements, or a request is running). */
  disabled?: boolean;
  /** What the field is for, read out by assistive technology. */
  label?: string;
}

/**
 * The request bar under the sheet: one line, in the person's own words. Panda
 * AI replies with a plan in the side drawer; nothing changes until it is
 * applied. The examples wait above the bar until it has focus, so at rest the
 * bar costs the drawing one row.
 */
export function AskPandaBar({ onAsk, starters, placeholder, className, disabled = false, label = "Ask Panda AI" }: Props) {
  const [text, setText] = useState("");
  const ready = !disabled && text.trim().length >= 3;

  const send = (value: string) => {
    const request = value.trim();
    if (disabled || request.length < 3) return;
    onAsk(request);
    setText("");
  };

  return (
    <form
      className={cn("group relative shrink-0", className)}
      onSubmit={(e) => {
        e.preventDefault();
        send(text);
      }}
    >
      <ul
        aria-label="Example requests"
        className={cn(
          "invisible absolute bottom-full left-0 z-20 mb-1.5 flex max-w-full flex-wrap gap-1.5 rounded-none border border-line bg-white p-2 opacity-0 shadow-drawer transition-opacity duration-150",
          !disabled && "group-focus-within:visible group-focus-within:opacity-100",
        )}
      >
        {starters.map((starter) => (
          <li key={starter}>
            <button
              type="button"
              onClick={(e) => {
                send(starter);
                e.currentTarget.blur();
              }}
              className="rounded-full border border-line px-2.5 py-1 text-caption-m text-ink-subtle outline-none hover:border-line-hover hover:bg-grey-50 focus-visible:shadow-focus"
            >
              {starter}
            </button>
          </li>
        ))}
      </ul>
      <div className={cn("flex h-11 items-center gap-2 rounded-none border border-line bg-white pl-3 pr-1.5 shadow-card focus-within:border-accent-500", disabled && "bg-surface-alt")}>
        <Sparkles className="size-4 shrink-0 text-accent-500" aria-hidden="true" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Escape hands the keyboard back to the drawing and its tool shortcuts
            if (e.key === "Escape") e.currentTarget.blur();
          }}
          placeholder={placeholder}
          aria-label={label}
          disabled={disabled}
          maxLength={600}
          className="h-full min-w-0 flex-1 bg-transparent text-caption-l text-ink outline-none placeholder:text-ink-muted"
        />
        <button
          type="submit"
          aria-label="Send to Panda AI"
          disabled={!ready}
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-none outline-none focus-visible:shadow-focus",
            ready ? "bg-accent-500 text-white hover:bg-accent-600" : "bg-surface-alt text-ink-disabled",
          )}
        >
          <ArrowUp className="size-4" aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
AskPandaBar.displayName = "AskPandaBar";
