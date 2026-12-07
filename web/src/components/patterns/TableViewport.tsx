import type { ReactNode } from "react";
import { cn } from "@/lib/shadcn-utils";

export function TableViewport({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className={cn("table-viewport min-h-24 min-w-0 flex-1 overflow-auto overscroll-contain", className)}>
      {children}
    </div>
  );
}
