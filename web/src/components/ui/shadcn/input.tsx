import type { ComponentProps } from "react";
import { cn } from "@/lib/shadcn-utils";

export function Input({ className, type, ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn("min-h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 py-2 text-base text-foreground placeholder:text-muted-foreground hover:border-primary-300 disabled:cursor-not-allowed disabled:bg-background disabled:text-muted-foreground aria-invalid:border-destructive", className)}
      {...props}
    />
  );
}
