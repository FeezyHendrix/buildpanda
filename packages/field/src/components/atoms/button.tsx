import { useSyncExternalStore } from "react";
import { contentWork } from "@buildpanda/rich-content/pending";
import { type PressableProps } from "@/platform/browser";
import { Spinner, type SpinnerTone } from "./spinner";
import { Text, type TextTone } from "./text";
import { cn } from "@/lib/utils";
import type { AccessRequirement } from "@/lib/access-requirement";
import { useProjectAccess } from "@/lib/project-access-provider";
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "md" | "lg";
interface ButtonProps extends Omit<PressableProps, "children" | "style"> {
    children: string;
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
    className?: string;
    permission?: AccessRequirement;
}
const spinnerTone: Record<ButtonVariant, SpinnerTone> = {
    primary: "current",
    secondary: "brand",
    ghost: "brand",
    danger: "brand",
};
const variantStyles: Record<ButtonVariant, string> = {
    primary: "bg-primary-500 enabled:hover:bg-primary-800 enabled:active:bg-primary-900",
    secondary: "border-[0.5px] border-border bg-surface enabled:hover:bg-grey-50 enabled:active:bg-grey-100",
    ghost: "bg-transparent enabled:hover:bg-grey-50 enabled:active:bg-grey-100",
    danger: "border border-error-200 bg-surface enabled:hover:bg-error-50 enabled:active:bg-error-100",
};
const labelTone: Record<ButtonVariant, TextTone> = {
    primary: "inverse",
    secondary: "default",
    ghost: "secondary",
    danger: "danger",
};
// 48px is the phone height of the v2 web button, so there is no `sm`.
const sizeStyles: Record<ButtonSize, string> = {
    md: "min-h-12 px-5 py-2.5",
    lg: "min-h-14 px-6 py-3",
};
export function Button({ children, variant = "primary", size = "md", loading = false, disabled, className, permission, onPress, ...props }: ButtonProps) {
    const { allows } = useProjectAccess();
    const addingImage = useSyncExternalStore(contentWork.subscribe, contentWork.getSnapshot, contentWork.getSnapshot);
    if (permission && !allows(permission))
        return null;
    const isDisabled = disabled === true || loading || addingImage;
    return (<button role="button" aria-disabled={isDisabled} aria-busy={loading} disabled={isDisabled} className={cn("flex-row items-center justify-center transition-transform duration-150 ease-out enabled:active:scale-[0.98] motion-reduce:transition-none motion-reduce:enabled:active:scale-100", variantStyles[variant], sizeStyles[size], isDisabled && "cursor-not-allowed opacity-50", className)} {...props} onClick={(event) => {
            if (!isDisabled && (!permission || allows(permission)))
                onPress?.(event);
        }} type="button">
      {loading ? (<Spinner size="sm" tone={spinnerTone[variant]}/>) : (<Text weight="semibold" tone={labelTone[variant]} className="shrink text-center text-sm">
          {children}
        </Text>)}
      <div className="field-stack w-0"/>
    </button>);
}
Button.displayName = "Button";
export type { ButtonProps, ButtonVariant, ButtonSize };
