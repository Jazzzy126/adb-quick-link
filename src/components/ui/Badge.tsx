import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";

export type BadgeTone = "success" | "info" | "warning" | "danger" | "neutral";

export interface BadgeProps extends ComponentProps<"span"> {
  tone?: BadgeTone;
  children: ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  success:
    "border-status-online/30 bg-status-online/12 text-emerald-700 dark:text-emerald-300",
  info: "border-accent-cyan/30 bg-accent-cyan/12 text-cyan-800 dark:text-cyan-300",
  warning:
    "border-accent-amber/30 bg-accent-amber/12 text-amber-800 dark:text-amber-300",
  danger:
    "border-error/30 bg-error-container text-on-error-container",
  neutral:
    "border-outline-variant bg-surface-container-high text-on-surface-variant",
};

/**
 * Semantic status pill with WCAG AA compliant contrast across light and dark surfaces.
 */
export function Badge({
  tone = "neutral",
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-4 tabular-nums",
        TONE_CLASSES[tone],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
