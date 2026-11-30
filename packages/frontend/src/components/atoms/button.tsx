import { contentWork } from "@buildpanda/rich-content/pending";
import { forwardRef, useSyncExternalStore, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { Spinner, type SpinnerTone } from "@/components/atoms/spinner";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const spinnerTone: Record<ButtonVariant, SpinnerTone> = {
  primary: "current",
  secondary: "brand",
  ghost: "brand",
  danger: "current",
};

const variantStyles: Record<ButtonVariant, string> = {
  primary: "bg-[#004DE7] text-white hover:bg-[#0041c4] active:bg-[#003aad]",
  secondary: "bg-[#F6F6F6] text-gray-900 hover:bg-gray-200 active:bg-gray-300",
  ghost: "bg-transparent text-gray-600 hover:bg-gray-100 active:bg-gray-200",
  danger: "bg-transparent text-red-600 hover:bg-red-50 active:bg-red-100",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-5 text-sm",
};

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      children,
      // A bare <button> inside a <form> submits it. Every chip, toggle and
      // row action in this app is a Button, so an unmarked one used to submit
      // the drawer it sits in (weather chips, inspection category chips).
      // Submitting is opt-in: FormDrawer/FormDialog pass type="submit".
      type = "button",
      ...props
    },
    ref,
  ) => {
    const addingImage = useSyncExternalStore(contentWork.subscribe, contentWork.getSnapshot, contentWork.getSnapshot);
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading || addingImage}
        aria-busy={loading || undefined}
        className={cn(
          "relative inline-flex items-center justify-center gap-2.5 rounded-lg font-semibold",
          "outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10",
        // a press answers at once; no movement for people who ask for less motion
        "transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100",
          "disabled:cursor-not-allowed disabled:opacity-50",
          variantStyles[variant],
          sizeStyles[size],
          className,
        )}
        {...props}
      >
        {loading && (
          <span className="absolute inset-0 inline-flex items-center justify-center">
            <Spinner size="xs" tone={spinnerTone[variant]} />
          </span>
        )}
        <span className={cn("inline-flex items-center gap-2.5", loading && "invisible")}>
          {children}
        </span>
      </button>
    );
  },
);

Button.displayName = "Button";

export { Button, type ButtonProps, type ButtonVariant, type ButtonSize };
