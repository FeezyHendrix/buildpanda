import Icon from "./icon";
import { CONTROL_CLASS } from "./input";
import { ICON_MUTED } from "@/constants/colors";
import { cn } from "@/lib/utils";

/** A form control that opens a picker. It looks like the text inputs beside it. */
export function SelectButton({ label, children, onPress }: {
    label: string;
    children: string;
    onPress: () => void;
}) {
    return (
        <button type="button" aria-label={label} onClick={onPress} className={cn(CONTROL_CLASS, "justify-between gap-2 text-left")}>
            <span className="min-w-0 truncate">{children}</span>
            <Icon name="chevron-down" size={16} color={ICON_MUTED} />
        </button>
    );
}
SelectButton.displayName = "SelectButton";
