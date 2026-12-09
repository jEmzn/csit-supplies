import type { ComponentProps } from "react";
import { cn } from "@/lib/shadcn-utils";

export function Empty({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="empty" className={cn("flex min-h-32 flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-primary-300 bg-primary-50/60 px-4 py-8 text-center", className)} {...props} />;
}

export function EmptyTitle({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="empty-title" className={cn("text-lg font-semibold text-primary", className)} {...props} />;
}

export function EmptyDescription({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="empty-description" className={cn("mt-1 text-muted-foreground", className)} {...props} />;
}

export function EmptyContent({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="empty-content" className={cn("mt-4 flex justify-center", className)} {...props} />;
}
