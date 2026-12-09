import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import Icon from "@/components/atoms/icon";
import { Card, Text } from "@/components/atoms";
import { href as routeHref } from "@/navigation";

export function HomeCard({ title, subtitle, href, children }: {
    title: string;
    subtitle?: string;
    href: string;
    children?: ReactNode;
}) {
    return (
        <Card className="p-4 sm:p-5">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <h3 className="font-heading-bold text-lg leading-tight text-ink">{title}</h3>
                    {subtitle ? <p className="mt-1 text-sm text-ink-muted">{subtitle}</p> : null}
                </div>
                <Link
                    to={routeHref(href)}
                    aria-label={`Open ${title}`}
                    className="grid size-11 shrink-0 touch-manipulation place-items-center rounded-lg bg-primary-50 text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500 active:bg-primary-100 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary-100"
                >
                    <Icon name="arrow-forward-outline" size={18} />
                </Link>
            </div>
            {children ? <div className="field-stack pt-3">{children}</div> : null}
        </Card>
    );
}

export function CardRow({ title, meta, onPress, trailing }: {
    title: string;
    meta?: string;
    onPress?: () => void;
    trailing?: ReactNode;
}) {
    const content = (
        <>
            <div className="field-stack min-w-0 flex-1">
                <Text weight="medium" className="text-sm" numberOfLines={2}>{title}</Text>
                {meta ? <Text tone="secondary" className="pt-0.5 text-xs">{meta}</Text> : null}
            </div>
            {trailing}
        </>
    );
    const classes = "flex min-h-12 items-center gap-3 border-t border-hairline py-2.5";
    return onPress ? (
        <button type="button" onClick={onPress} className={`${classes} touch-manipulation rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500 active:bg-surface-alt`}>
            {content}
        </button>
    ) : <div className={classes}>{content}</div>;
}

export function CardEmpty({ children }: { children: string }) {
    return <Text tone="secondary" className="border-t border-hairline pt-3 text-sm">{children}</Text>;
}
