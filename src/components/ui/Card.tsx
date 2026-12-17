import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";

export interface CardProps extends ComponentProps<"section"> {
  children: ReactNode;
}

/**
 * Surface card container using semantic Cobalt-Slate design tokens.
 */
export function Card({ className, children, ...props }: CardProps) {
  return (
    <section
      className={cn(
        "rounded-lg border border-outline-variant bg-surface-container-lowest dark:bg-surface-container p-gutter-lg",
        className
      )}
      {...props}
    >
      {children}
    </section>
  );
}

export interface CardHeaderProps {
  icon?: ReactNode;
  title: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/**
 * Standardized card header with leading icon, title, optional count badge, and right-aligned actions.
 */
export function CardHeader({
  icon,
  title,
  badge,
  actions,
  className,
}: CardHeaderProps) {
  return (
    <div
      className={cn(
        "mb-3 flex shrink-0 items-center justify-between gap-2",
        className
      )}
    >
      <h2 className="font-headline flex items-center gap-2 text-base font-bold text-on-surface">
        {icon}
        <span>{title}</span>
        {badge}
      </h2>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
