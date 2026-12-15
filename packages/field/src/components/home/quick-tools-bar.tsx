import { Link } from "react-router-dom";
import Icon from "@/components/atoms/icon";
import type { HomeTool } from "@/lib/home-tools";
import { href } from "@/navigation";

export const QUICK_TOOL_SLOTS = 4;

export function QuickToolsBar({ tools }: { tools: readonly HomeTool[] }) {
    return (
        <nav className="min-w-0 border border-line bg-surface px-4 pb-2 pt-2 sm:px-5" aria-labelledby="overview-tools">
            <div className="flex items-center justify-between gap-3">
                <h2 id="overview-tools" className="font-heading-semibold text-base text-ink">Quick tools</h2>
                <Link to="/tools" className="flex min-h-11 touch-manipulation items-center gap-1.5 text-sm font-semibold text-primary-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500 active:opacity-70">
                    All tools <Icon name="arrow-forward-outline" size={15} />
                </Link>
            </div>
            {tools.length > 0 ? (
                <ul className="grid grid-cols-2 gap-x-2">
                    {tools.slice(0, QUICK_TOOL_SLOTS).map((tool) => (
                        <li key={tool.key} className="min-w-0 border-t border-hairline">
                            <Link
                                to={href(tool.href)}
                                className="flex min-h-12 touch-manipulation items-center gap-2 px-1 py-1.5 text-sm font-medium leading-snug text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500 active:bg-surface-alt [@media(hover:hover)_and_(pointer:fine)]:hover:bg-surface-alt"
                            >
                                <span className="grid size-8 shrink-0 place-items-center bg-surface-alt text-primary-500">
                                    <Icon name={tool.icon} size={17} />
                                </span>
                                <span className="min-w-0 break-words">{tool.label}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : null}
        </nav>
    );
}
