import type { ComponentProps, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";

export type ButtonVariant =
  | "primary"
  | "info"
  | "secondary"
  | "ghost"
  | "danger";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-on-primary shadow-xs hover:bg-primary/90 disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:shadow-none focus-visible:ring-primary",
  info:
    "bg-primary text-on-primary font-semibold shadow-xs hover:bg-primary/90 focus-visible:ring-primary",
  secondary:
    "border border-outline-variant bg-surface-container-lowest dark:bg-surface-container text-on-surface shadow-xs hover:bg-surface-container dark:hover:bg-surface-container-high focus-visible:ring-primary",
  ghost:
    "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface focus-visible:ring-primary",
  danger:
    "border border-error/25 bg-error-container text-on-error-container hover:bg-error hover:text-on-error focus-visible:ring-error",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-7 px-2.5 text-xs gap-1.5",
  md: "h-8 px-3 text-[13px] gap-1.5",
  lg: "h-9 px-4 text-sm font-semibold gap-2",
  icon: "h-8 w-8 p-0",
};

/**
 * Shared accessible button primitive with consistent sizing, loading state, and focus ring.
 */
export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      data-icon-btn={size === "icon" ? "" : undefined}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-55",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 size={13} className="animate-spin shrink-0" />}
      {children}
    </button>
  );
}
