import type { ComponentProps } from "react";
import { cn } from "@/lib/shadcn-utils";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cn("min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-base text-foreground placeholder:text-muted-foreground hover:border-primary-300 disabled:bg-background disabled:text-muted-foreground aria-invalid:border-destructive", className)} {...props} />;
}
