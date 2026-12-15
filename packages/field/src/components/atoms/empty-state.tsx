import type { ComponentProps, ReactNode } from "react";
import Icon from "./icon";

/** The one empty state: icon tile, short title, one line of help. Mirrors the v2 web app. */
export function EmptyState({ icon = "file-tray-outline", title, description, children }: {
    icon?: ComponentProps<typeof Icon>["name"];
    title: ReactNode;
    description?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <div className="mx-auto flex w-full max-w-md flex-col items-center px-6 py-12 text-center">
            <span className="grid size-9 place-items-center border border-line bg-surface text-ink shadow-sm">
                <Icon name={icon} size={16} />
            </span>
            <p className="mt-4 text-balance text-base font-semibold text-grey-800">{title}</p>
            {description ? <p className="mt-1 text-pretty text-sm text-grey-450">{description}</p> : null}
            {children ? <div className="mt-4">{children}</div> : null}
        </div>
    );
}
EmptyState.displayName = "EmptyState";
