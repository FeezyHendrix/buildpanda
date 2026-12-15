import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

// The soft badge of the v2 web app.
const toneStyles: Record<BadgeTone, string> = {
    neutral: "border-border bg-grey-50 text-black-500",
    success: "border-success-100 bg-success-50 text-success-500",
    warning: "border-warning-100 bg-warning-50 text-warning-500",
    danger: "border-error-100 bg-error-50 text-error-500",
    info: "border-primary-50 bg-primary-50 text-primary-500",
};

/** The one status pill. The first letter is raised because some statuses arrive in lower case. */
export function Badge({ tone = "neutral", className, children, ...props }: {
    tone?: BadgeTone;
    className?: string;
    children: ReactNode;
    "aria-label"?: string;
}) {
    return (
        <span {...props} className={cn("inline-block shrink-0 self-center whitespace-nowrap rounded-full border px-2 text-xs font-medium leading-5 first-letter:uppercase", toneStyles[tone], className)}>
            {children}
        </span>
    );
}
Badge.displayName = "Badge";
