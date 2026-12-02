import { type ReactNode } from "react";
import { useSetPageTitle } from "@/contexts/page-title-context";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  badges?: ReactNode;
  className?: string;
  /**
   * Project pages show their title in the top bar, like Build stages. With this
   * set the header puts the title there and renders only its action row.
   */
  topBar?: boolean;
}

function TopBarHeader({ title, description, actions, badges, className }: PageHeaderProps) {
  useSetPageTitle(title, description);
  if (!actions && !badges) return null;
  return <div className={cn("flex flex-wrap items-center justify-end gap-2", className)}>{badges}{actions}</div>;
}

function PageHeader({
  title,
  description,
  actions,
  badges,
  className,
  topBar = false,
}: PageHeaderProps) {
  if (topBar) return <TopBarHeader title={title} description={description} actions={actions} badges={badges} className={className} />;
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
