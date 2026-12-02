import { ContentText } from "@/components/molecules/rich-content";
import { Spinner } from "@/components/atoms/spinner";
import { FormattedMessage } from "./formatted-message";
import type { ChatMessage } from "@/hooks/use-panda-ai-chat";

/**
 * A question sits in a grey block on the right. An answer is plain text across
 * the full pane width: answers are long and carry lists, and a 440px pane has
 * no room to spend on a bubble around them.
 */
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
  if (message.role === "user") {
    return (
      <div className="ml-auto max-w-[85%] whitespace-pre-wrap bg-[#F5F5F5] px-3 py-2 text-caption-l font-medium text-black-500">
        <ContentText value={message.content} />
      </div>
    );
  }

  if (message.content) return <FormattedMessage content={message.content} />;
  return isLast && streaming && !activeTool ? <Spinner size="sm" /> : null;
}
