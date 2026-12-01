import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  badges?: ReactNode;
  className?: string;
}

function PageHeader({
  title,
  description,
  actions,
  badges,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col lg:items-center gap-4 sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
    >
      <div className="flex-1 min-w-0 order-2 lg:order-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-body-l font-semibold text-ink text-balance">
            {title}
          </h1>
          {/* {badges} */}
        </div>
        {description && (
          <p className="mt-1 max-w-2xl text-caption-l text-ink-muted text-pretty">
            {description}
          </p>
        )}
      </div>
      {badges}
      {actions && (
        <div className="flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 order-1 self-end lg:order-2 lg:self-auto">
          {actions}
        </div>
      )}
    </div>
  );
}

PageHeader.displayName = "PageHeader";

export { PageHeader, type PageHeaderProps };
