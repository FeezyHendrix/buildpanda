import type { ReactNode } from "react";
import { Spinner } from "@/components/atoms/spinner";
import { cn } from "@/lib/utils";

export interface ChartCardProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  isLoading?: boolean;
  isEmpty?: boolean;
  emptyLabel?: string;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  /** No frame or title bar: for a chart that sits inside another card. */
  plain?: boolean;
}

export function ChartCard({
  title,
  subtitle,
  action,
  isLoading,
  isEmpty,
  emptyLabel = "No data available",
  children,
  className,
  contentClassName,
  plain = false,
}: ChartCardProps) {
  const body = (
    <div className={cn("relative h-[300px] w-full", contentClassName)}>
      {isLoading ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/50">
          <Spinner size="md" />
        </div>
      ) : isEmpty ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <p className="text-center text-caption-l text-grey-450">{emptyLabel}</p>
        </div>
      ) : (
        children
      )}
    </div>
  );

  // inside another card: a small heading and the chart, with no frame of its own
  if (plain) {
    return (
      <div className={cn("flex flex-col gap-3", className)}>
        <div>
          <h4 className="text-xs font-semibold text-grey-450">{title}</h4>
          {subtitle ? <p className="mt-0.5 text-xs text-grey-450">{subtitle}</p> : null}
        </div>
        {body}
      </div>
    );
  }

  return (
    <section className={cn("flex min-w-0 flex-col border border-[#EEEEEE] bg-white", className)}>
      <header className="flex h-8.25 shrink-0 items-center justify-between gap-3 border-b border-[#EEEEEE] px-3.5">
        <h3 className="truncate text-sm font-medium leading-[20px] text-[#1E1E1E]">{title}</h3>
        {action}
      </header>
      <div className="flex flex-col gap-2 p-3.5">
        {subtitle ? <p className="text-xs text-grey-450">{subtitle}</p> : null}
        {body}
      </div>
    </section>
  );
}
