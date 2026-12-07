"use client";

import type { ComponentProps } from "react";
import * as Primitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/shadcn-utils";

export const Select = Primitive.Root;
export const SelectValue = Primitive.Value;

export function SelectTrigger({ className, children, ...props }: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger
      data-slot="select-trigger"
      className={cn("flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-card px-3 py-2 text-left text-base text-foreground hover:border-primary-300 disabled:bg-background disabled:text-muted aria-invalid:border-destructive", className)}
      {...props}
    >
      <span className="min-w-0 truncate">{children}</span>
      <Primitive.Icon asChild><ChevronDown className="size-4 shrink-0 text-muted" aria-hidden /></Primitive.Icon>
    </Primitive.Trigger>
  );
}

export function SelectContent({ className, children, ...props }: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        data-slot="select-content"
        position="popper"
        align="start"
        sideOffset={5}
        collisionPadding={12}
        className={cn("z-[70] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-md border border-line bg-surface text-ink shadow-pop", className)}
        {...props}
      >
        <Primitive.Viewport className="max-h-[min(18rem,var(--radix-select-content-available-height))] p-1">{children}</Primitive.Viewport>
      </Primitive.Content>
    </Primitive.Portal>
  );
}

export function SelectItem({ className, children, ...props }: ComponentProps<typeof Primitive.Item>) {
  return (
    <Primitive.Item
      data-slot="select-item"
      className={cn("relative flex min-h-10 cursor-default items-center rounded-sm py-1.5 pr-8 pl-2 text-sm outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-primary-50 data-[highlighted]:text-primary data-[state=checked]:font-semibold", className)}
      {...props}
    >
      <Primitive.ItemText>{children}</Primitive.ItemText>
      <Primitive.ItemIndicator className="absolute right-2 text-primary"><Check className="size-4" aria-hidden /></Primitive.ItemIndicator>
    </Primitive.Item>
  );
}
