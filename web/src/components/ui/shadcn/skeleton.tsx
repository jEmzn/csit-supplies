import type { ComponentProps } from "react";
import { cn } from "@/lib/shadcn-utils";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn("animate-pulse rounded-md bg-secondary motion-reduce:animate-none", className)} {...props} />;
}
