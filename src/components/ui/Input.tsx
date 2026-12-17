import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

export interface InputProps extends ComponentProps<"input"> {
  mono?: boolean;
  accent?: "emerald" | "sky" | "primary";
  invalid?: boolean;
}

/**
 * Standardized text input with dual-theme surface, accessible placeholder contrast, and validation state.
 */
export function Input({
  mono = false,
  accent = "primary",
  invalid = false,
  className,
  ...props
}: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(
        "h-9 w-full rounded-md border bg-surface-container-low dark:bg-surface-container-high px-3 text-[13px] text-on-surface placeholder:text-outline transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-55",
        mono && "font-mono placeholder:font-sans tabular-nums",
        invalid
          ? "border-error focus:border-error focus:ring-error/25"
          : accent === "sky"
            ? "border-outline-variant focus:border-accent-cyan focus:ring-accent-cyan/25"
            : "border-outline-variant focus:border-primary focus:ring-primary/25",
        className
      )}
      {...props}
    />
  );
}
