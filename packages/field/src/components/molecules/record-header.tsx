import type { ReactNode } from "react";
import { PendingBadge } from "@/components/atoms";
import { StatusBadge } from "./list-row";

/** The top of every record: where it stands, what it is called, then what it says. */
export function RecordHeader({ title, status, reference, pending, badges, children }: {
    title: string;
    status?: string;
    /** A human number such as RFI-12. */
    reference?: string;
    pending?: boolean;
    badges?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <div className="-mx-4 -mt-4 flex flex-col gap-3 border-b border-line bg-surface px-4 py-4">
            {status || reference || pending || badges ? (
                <div className="flex flex-wrap items-center gap-2">
                    {reference ? <span className="text-sm font-medium text-ink-muted">{reference}</span> : null}
                    {status ? <StatusBadge status={status} /> : null}
                    {badges}
                    {pending ? <PendingBadge /> : null}
                </div>
            ) : null}
            <h2 className="text-balance font-heading-semibold text-xl text-ink">{title}</h2>
            {children}
        </div>
    );
}
RecordHeader.displayName = "RecordHeader";
