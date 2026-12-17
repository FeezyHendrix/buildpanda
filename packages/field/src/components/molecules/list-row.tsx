import type { ReactNode } from "react";
import { Badge } from "@/components/atoms";
import Icon from "@/components/atoms/icon";
import { statusLabel, statusTone } from "@/lib/status";
import { cn } from "@/lib/utils";

interface ListRowProps {
    title: ReactNode;
    meta?: ReactNode;
    leading?: ReactNode;
    /** Replaces the chevron: an amount, a badge, a pending mark. */
    trailing?: ReactNode;
    onPress?: () => void;
    disabled?: boolean;
    "aria-label"?: string;
    titleClassName?: string;
    children?: ReactNode;
}

/** The one record row. Put it in a Card (or a SearchableList), which draws the dividers. */
export function ListRow({ title, meta, leading, trailing, onPress, disabled, titleClassName, children, ...props }: ListRowProps) {
    const body = (
        <>
            {leading}
            <span className="min-w-0 flex-1">
                <span className={cn("line-clamp-2 text-base font-medium leading-snug text-ink", titleClassName)}>{title}</span>
                {meta ? <span className="mt-0.5 line-clamp-2 text-sm text-ink-muted">{meta}</span> : null}
                {children}
            </span>
            {trailing ?? (onPress ? <span className="text-grey-300"><Icon name="chevron-forward" size={18} /></span> : null)}
        </>
    );
    const layout = "flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left";
    return onPress ? (
        <button {...props} type="button" onClick={onPress} disabled={disabled} className={cn(layout, "justify-start transition-colors active:bg-surface-alt disabled:opacity-60")}>{body}</button>
    ) : <div className={layout}>{body}</div>;
}
ListRow.displayName = "ListRow";

export function StatusBadge({ status }: { status: string }) {
    return <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>;
}
StatusBadge.displayName = "StatusBadge";

/** A titled group on the page ground, with an optional way to the full list. */
export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
    return (
        <section className="flex min-w-0 flex-col">
            <div className="flex min-h-11 items-center justify-between gap-3">
                <h2 className="font-heading-semibold text-base text-ink">{title}</h2>
                {action}
            </div>
            {children}
        </section>
    );
}
Section.displayName = "Section";
