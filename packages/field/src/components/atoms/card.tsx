import { type ViewProps } from "@/platform/browser";
import { cn } from "@/lib/utils";
interface CardProps extends ViewProps {
    className?: string;
}
/** A white section on the grey page. On a phone it runs edge to edge, so records get the full width. */
export function Card({ className, ...props }: CardProps) {
    return (<div className={cn("field-stack -mx-4 divide-y divide-hairline overflow-hidden border-y border-line bg-surface sm:mx-0 sm:border-x", className)} {...props}/>);
}
Card.displayName = "Card";
export type { CardProps };
