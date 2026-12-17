import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "../lib/utils";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: Array<SelectOption<T>>;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  contentClassName?: string;
}

export function Select<T extends string = string>({
  value,
  onValueChange,
  options,
  placeholder = "请选择",
  disabled = false,
  ariaLabel,
  className,
  contentClassName,
}: SelectProps<T>) {
  return (
    <SelectPrimitive.Root
      value={value}
      onValueChange={(v) => onValueChange(v as T)}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className={cn(
          "inline-flex h-8 cursor-pointer items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container-high px-2.5 text-[13px] text-on-surface transition-colors hover:bg-surface-container dark:hover:bg-surface-container-highest focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-55",
          className
        )}
      >
        <span className="truncate">
          <SelectPrimitive.Value placeholder={placeholder} />
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown
            size={13}
            className="shrink-0 text-on-surface-variant transition-transform duration-150 [[data-state=open]>&]:rotate-180"
          />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className={cn(
            "ui-select-content z-[60] max-h-64 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest dark:bg-surface-container p-1 text-on-surface shadow-xl",
            contentClassName
          )}
        >
          <SelectPrimitive.Viewport className="max-h-60 overflow-y-auto p-0.5">
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={opt.value}
                className="relative flex cursor-pointer select-none items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[13px] text-on-surface outline-none transition-colors data-[disabled]:pointer-events-none data-[highlighted]:bg-secondary-container/60 data-[highlighted]:text-on-secondary-container data-[state=checked]:font-semibold data-[state=checked]:text-primary"
              >
                <SelectPrimitive.ItemText>
                  <span className="truncate">{opt.label}</span>
                </SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="shrink-0 text-primary">
                  <Check size={12} />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
