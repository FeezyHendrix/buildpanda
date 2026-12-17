import { Link } from "react-router-dom";
import { Card } from "@/components/atoms";
import Icon from "@/components/atoms/icon";
import { Section } from "@/components/molecules/list-row";
import type { HomeTool } from "@/lib/home-tools";
import { href } from "@/navigation";

export const QUICK_TOOL_SLOTS = 4;

export function QuickToolsBar({ tools }: { tools: readonly HomeTool[] }) {
    return (
        <Section title="Quick tools" action={<Link to="/tools" className="-mr-2 flex min-h-11 items-center px-2 text-sm font-semibold text-primary-500 active:opacity-60">All tools</Link>}>
            {tools.length > 0 ? (
                <Card className="grid grid-cols-4 divide-x divide-y-0">
                    {tools.slice(0, QUICK_TOOL_SLOTS).map((tool) => (
                        <Link key={tool.key} to={href(tool.href)} className="flex min-h-20 flex-col items-center justify-center gap-1.5 px-1 py-3 text-center text-xs font-medium text-ink active:bg-surface-alt">
                            <span className="text-primary-500"><Icon name={tool.icon} size={26} /></span>
                            {tool.label}
                        </Link>
                    ))}
                </Card>
            ) : null}
        </Section>
    );
}
