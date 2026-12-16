import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/atoms";
import { Section } from "@/components/molecules/list-row";
import { href as routeHref } from "@/navigation";

/** One block of Home: what it is, the way to all of it, and the few records that matter now. */
export function HomeCard({ title, href, children }: { title: string; href: string; children: ReactNode }) {
    return (
        <Section title={title} action={
            <Link to={routeHref(href)} aria-label={`Open ${title}`} className="-mr-2 flex min-h-11 items-center px-2 text-sm font-semibold text-primary-500 active:opacity-60">See all</Link>
        }>
            <Card>{children}</Card>
        </Section>
    );
}

export function CardEmpty({ children }: { children: string }) {
    return <p className="px-4 py-5 text-sm text-ink-muted">{children}</p>;
}
