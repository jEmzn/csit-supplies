"use client";

import type { ComponentProps } from "react";
import * as Primitive from "@radix-ui/react-dropdown-menu";
import { cn } from "@/lib/shadcn-utils";

export const DropdownMenu = Primitive.Root;
export const DropdownMenuTrigger = Primitive.Trigger;
export const DropdownMenuLabel = Primitive.Label;

export function DropdownMenuContent({ className, sideOffset = 8, ...props }: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        collisionPadding={12}
        className={cn("z-[45] min-w-48 rounded-md border border-line bg-surface p-1 text-ink shadow-pop", className)}
        {...props}
      />
    </Primitive.Portal>
  );
}

export function DropdownMenuItem({ className, ...props }: ComponentProps<typeof Primitive.Item>) {
  return <Primitive.Item data-slot="dropdown-menu-item" className={cn("flex min-h-10 cursor-default items-center gap-2 rounded-sm px-2 text-sm outline-none data-[highlighted]:bg-primary-50", className)} {...props} />;
}
