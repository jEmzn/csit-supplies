"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { ComponentProps } from "react";
import { cn } from "@/lib/shadcn-utils";

export const Dialog = DialogPrimitive.Root;
export const DialogPortal = DialogPrimitive.Portal;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const DialogDescription = DialogPrimitive.Description;

export function DialogOverlay({ className, ...props }: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return <DialogPrimitive.Overlay data-slot="dialog-overlay" className={cn("fixed inset-0 z-50 bg-primary-900/60", className)} {...props} />;
}

const dialogPlacement = {
  center: "inset-x-0 bottom-0 max-h-[92dvh] w-full rounded-t-lg sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%_-_2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg",
  right: "inset-y-0 right-0 w-[calc(100%-2rem)] max-w-xs border-l border-line",
  fullscreen: "inset-0",
};

export function DialogContent({ className, placement = "center", ...props }: ComponentProps<typeof DialogPrimitive.Content> & { placement?: keyof typeof dialogPlacement }) {
  return (
    <DialogPrimitive.Content
      data-slot="dialog-content"
      className={cn(
        "fixed z-50 flex flex-col bg-card text-card-foreground shadow-pop",
        dialogPlacement[placement],
        className,
      )}
      {...props}
    />
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title data-slot="dialog-title" className={cn("text-lg font-bold text-primary", className)} {...props} />;
}
