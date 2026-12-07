import { COMMON_TEXT } from "@/constants/common";
import type { ComponentProps } from "react";
import { cn } from "@/lib/shadcn-utils";

export function Pagination({ className, ...props }: ComponentProps<"nav">) {
  return <nav data-slot="pagination" aria-label={COMMON_TEXT.paginationLabel} className={cn("w-full", className)} {...props} />;
}

export function PaginationContent({ className, ...props }: ComponentProps<"ul">) {
  return <ul data-slot="pagination-content" className={cn("flex items-center justify-between gap-3", className)} {...props} />;
}
