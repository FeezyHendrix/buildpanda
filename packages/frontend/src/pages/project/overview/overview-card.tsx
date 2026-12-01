import type { HTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface OverviewCardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  title: string;
  /** Right side of the header bar, usually a `CardHeaderLink`. */
  action?: ReactNode;
  children: ReactNode;
}

/**
 * The overview's one card: square corners, hairline border and a 33px title
 * bar. Every panel on the page renders through it so they read as one set.
 */
export function OverviewCard({ title, action, children, className, ...rest }: OverviewCardProps) {
  return (
    <section className={cn("flex min-w-0 flex-col border border-[#EEEEEE] bg-white", className)} {...rest}>
      <header className="flex h-8.25 shrink-0 items-center justify-between gap-3 border-b border-[#EEEEEE] px-3.5">
        <h3 className="truncate text-sm font-medium leading-[20px] text-[#1E1E1E]">{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

OverviewCard.displayName = "OverviewCard";

const HEADER_LINK_CLASS =
  "inline-flex shrink-0 items-center gap-1.25 text-[12px] font-semibold leading-[16px] text-[#004DE7] hover:underline";

/** "↗ View All" — the blue action in a card's title bar. */
export function CardHeaderLink({ children, ...props }: LinkProps) {
  return (
    <Link className={HEADER_LINK_CLASS} {...props}>
      <ArrowUpRight className="size-3.5" strokeWidth={2} aria-hidden />
      {children}
    </Link>
  );
}

CardHeaderLink.displayName = "CardHeaderLink";

/** Same look as `CardHeaderLink` for actions that change this page rather than navigate. */
export function CardHeaderButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={HEADER_LINK_CLASS}>
      <ArrowUpRight className="size-3.5" strokeWidth={2} aria-hidden />
      {children}
    </button>
  );
}

CardHeaderButton.displayName = "CardHeaderButton";

/** The small label over a section inside a card ("Next key dates"). */
export function SectionEyebrow({ children, className }: { children: string; className?: string }) {
  return (
    <p className={cn("text-xs font-semibold text-grey-450", className)}>
      {children}
    </p>
  );
}

SectionEyebrow.displayName = "SectionEyebrow";
