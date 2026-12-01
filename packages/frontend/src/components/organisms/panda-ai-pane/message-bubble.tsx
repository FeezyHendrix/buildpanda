import { ContentText } from "@/components/molecules/rich-content";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/atoms/spinner";
import { FormattedMessage } from "./formatted-message";
import type { ChatMessage } from "@/hooks/use-panda-ai-chat";

export function MessageBubble({
  message,
  isLast,
  streaming,
  activeTool,
}: {
  message: ChatMessage;
  isLast: boolean;
  streaming: boolean;
  activeTool: string | null;
}) {
  return (
    <div
      className={cn(
        "flex w-full max-w-[85%]",
        message.role === "user" ? "ml-auto justify-end" : "mr-auto justify-start",
      )}
    >
      <div
        className={cn(
          "px-3 py-2 text-caption-l",
          message.role === "user"
            ? "bg-primary-500 text-white"
            : "border-[0.5px] border-[#EBEBEB] bg-[#F9FAFB] text-black-500",
        )}
      >
        {message.role === "assistant" ? (
          message.content ? (
            <FormattedMessage content={message.content} />
          ) : isLast && streaming && !activeTool ? (
            <Spinner size="sm" />
          ) : null
        ) : (
          <div className="whitespace-pre-wrap"><ContentText value={message.content} /></div>
        )}
      </div>
    </div>
  );
}
