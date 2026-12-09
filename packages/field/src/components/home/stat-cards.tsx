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
    warning: "text-warning-200",
    danger: "text-error-200",
    default: "text-primary-100",
};

export function StatCards({ stats }: { stats: readonly Stat[] }) {
    return (
        <section className="min-w-0 rounded-2xl bg-primary-900 px-4 pb-4 pt-4 text-white sm:p-5" aria-labelledby="overview-today">
            <h2 id="overview-today" className="mb-3 font-heading-bold text-xl">Today on site</h2>
            <ul className={`grid ${stats.length === 1 ? "grid-cols-1" : "grid-cols-2"} gap-px overflow-hidden rounded-xl border border-primary-100/30 bg-primary-100/30 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none`}>
                {stats.map((stat) => (
                    <li key={stat.href} className={`min-w-0 bg-primary-900 ${stats.length === 3 ? "last:col-span-2 sm:last:col-span-1" : ""}`}>
                        <Link
                            to={href(stat.href)}
                            className="grid h-full min-h-24 touch-manipulation content-between gap-1.5 px-3 py-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white active:bg-primary-700 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary-800"
                        >
                            <span className="flex items-center justify-between gap-1">
                                <span className="font-heading-semibold text-3xl tabular-nums leading-none">{stat.value}</span>
                                <span className="shrink-0 text-primary-100"><Icon name="arrow-forward-outline" size={15} /></span>
                            </span>
                            <span className="grid min-w-0 gap-0.5">
                                <span className="break-words text-sm font-semibold leading-snug">{stat.label}</span>
                                <span className={`break-words text-xs leading-snug ${detailClass[stat.tone ?? "default"]}`}>{stat.detail}</span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
