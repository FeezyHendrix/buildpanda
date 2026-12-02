import type React from "react";

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={i} className="bg-[#F5F5F5] px-1 py-0.5 text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

interface ListItem {
  text: string;
  /** Bullets written under a numbered item. */
  children: string[];
}

interface OpenList {
  ordered: boolean;
  /** The number the model wrote, so a list split by a blank line does not restart at 1. */
  start: number;
  items: ListItem[];
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5 marker:text-grey-450">
      {items.map((item, i) => (
        <li key={i}>{renderInline(item)}</li>
      ))}
    </ul>
  );
}

/** Renders the small Markdown subset the assistant writes: headings, lists, bold and inline code. */
export function FormattedMessage({ content }: { content: string }) {
  const blocks: React.ReactNode[] = [];
  let list: OpenList | null = null;

  const flushList = () => {
    if (!list) return;
    const { ordered, start, items } = list;
    blocks.push(
      ordered ? (
        <ol key={blocks.length} start={start} className="list-decimal space-y-2 pl-5 marker:font-semibold marker:tabular-nums">
          {items.map((item, i) => (
            <li key={i}>
              {renderInline(item.text)}
              {item.children.length > 0 ? <div className="mt-1"><Bullets items={item.children} /></div> : null}
            </li>
          ))}
        </ol>
      ) : (
        <Bullets key={blocks.length} items={items.map((item) => item.text)} />
      ),
    );
    list = null;
  };

  for (const raw of content.split("\n")) {
    const line = raw.trim();
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    const bullet = line.match(/^[-*]\s+(.*)$/);
    const numbered = line.match(/^(\d+)\.\s+(.*)$/);

    if (heading) {
      flushList();
      blocks.push(
        <p key={blocks.length} className="pt-1 font-semibold">
          {renderInline(heading[1]!)}
        </p>,
      );
    } else if (bullet) {
      if (list?.ordered) {
        list.items[list.items.length - 1]!.children.push(bullet[1]!);
      } else {
        list ??= { ordered: false, start: 1, items: [] };
        list.items.push({ text: bullet[1]!, children: [] });
      }
    } else if (numbered) {
      if (!list?.ordered) {
        flushList();
        list = { ordered: true, start: Number(numbered[1]), items: [] };
      }
      list.items.push({ text: numbered[2]!, children: [] });
    } else if (line === "") {
      // A blank line inside a numbered list is spacing, not the end of the list.
      if (!list?.ordered) flushList();
    } else {
      flushList();
      blocks.push(<p key={blocks.length}>{renderInline(line)}</p>);
    }
  }
  flushList();

  return <div className="space-y-2 text-caption-l leading-relaxed text-black-500">{blocks}</div>;
}
