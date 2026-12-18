import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";

export interface DialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  iconTone?: "emerald" | "sky" | "primary" | "amber";
  headerActions?: ReactNode;
  contentClassName?: string;
  children: ReactNode;
}

const ICON_TONE_CLASSES: Record<NonNullable<DialogShellProps["iconTone"]>, string> = {
  emerald: "border border-outline-variant bg-surface-container text-on-surface",
  sky: "border border-outline-variant bg-surface-container text-on-surface",
  primary: "border border-outline-variant bg-surface-container text-on-surface",
  amber: "border border-outline-variant bg-surface-container text-on-surface",
};

/**
 * Standardized modal dialog shell wrapping Radix Dialog with dual-theme Cobalt-Slate surfaces.
 */
export function DialogShell({
  open,
  onOpenChange,
  title,
  description,
  icon,
  iconTone = "primary",
  headerActions,
  contentClassName,
  children,
}: DialogShellProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 dark:bg-black/65 backdrop-blur-[2px]" />
        <Dialog.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex w-[min(92vw,580px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-xl border border-outline-variant bg-surface-container-lowest dark:bg-surface-container p-6 text-on-surface shadow-2xl focus:outline-none",
            contentClassName
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-outline-variant pb-4">
            <div className="flex items-center gap-3">
              {icon && (
                <div
                  className={cn(
                    "grid h-9 w-9 shrink-0 place-items-center rounded-md",
                    ICON_TONE_CLASSES[iconTone]
                  )}
                >
                  {icon}
                </div>
              )}
              <div>
                <Dialog.Title className="font-headline text-base font-bold text-on-surface">
                  {title}
                </Dialog.Title>
                {description && (
                  <Dialog.Description className="mt-0.5 text-[13px] text-on-surface-variant">
                    {description}
                  </Dialog.Description>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {headerActions}
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="关闭"
                  data-icon-btn=""
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container-high text-on-surface-variant transition-colors hover:bg-surface-container-high dark:hover:bg-surface-container-highest hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <X size={16} />
                </button>
              </Dialog.Close>
            </div>
          </div>

          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
