import { Link } from "react-router-dom";
import Icon from "@/components/atoms/icon";
import { href } from "@/navigation";

export interface Stat {
    label: string;
    value: number;
    detail: string;
    href: string;
    tone?: "warning" | "danger";
}

const detailClass = {
    warning: "text-warning-500",
    danger: "text-error-500",
    default: "text-ink-muted",
};

export function StatCards({ stats }: { stats: readonly Stat[] }) {
    return (
        <section className="min-w-0 border border-line bg-surface" aria-labelledby="overview-today">
            <h2 id="overview-today" className="border-b border-line px-4 py-3 font-heading-semibold text-base text-ink sm:px-5">Today on site</h2>
            <ul className="divide-y divide-hairline">
                {stats.map((stat) => (
                    <li key={stat.href}>
                        <Link
                            to={href(stat.href)}
                            className="flex min-h-14 touch-manipulation items-center gap-3 px-4 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500 active:bg-surface-alt sm:px-5 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-surface-alt"
                        >
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-medium text-ink">{stat.label}</span>
                                <span className={`block text-xs ${detailClass[stat.tone ?? "default"]}`}>{stat.detail}</span>
                            </span>
                            <span className="text-xl font-semibold tabular-nums text-ink">{stat.value}</span>
                            <span className="text-ink-muted"><Icon name="chevron-forward" size={16} /></span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
