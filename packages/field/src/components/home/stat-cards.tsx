import { Link } from "react-router-dom";
import Icon from "@/components/atoms/icon";
import { href } from "@/navigation";

export interface Stat {
    key: string;
    label: string;
    value: number;
    href: string;
    icon: "alert-circle-outline" | "cloud-upload-outline" | "cube-outline";
    tone: "danger" | "warning" | "neutral";
}

const toneClass = { danger: "text-error-500", warning: "text-warning-500", neutral: "text-ink-muted" };

/** Only what needs a person. A row of zeros says nothing, so a zero is never shown. */
export function AttentionRows({ stats }: { stats: readonly Stat[] }) {
    return stats.filter((stat) => stat.value > 0).map((stat) => (
        <Link key={stat.key} to={href(stat.href)} className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-surface-alt">
            <span className={toneClass[stat.tone]}><Icon name={stat.icon} size={22} /></span>
            <span className="min-w-0 flex-1 text-base font-medium text-ink">{stat.value} {stat.label}</span>
            <span className="text-grey-300"><Icon name="chevron-forward" size={18} /></span>
        </Link>
    ));
}
