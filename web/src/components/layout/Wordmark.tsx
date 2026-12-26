import { LAYOUT_TEXT } from "@/constants/layout";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Wordmark({ mark, logoOnlyOnMobile }: { mark?: ReactNode; logoOnlyOnMobile?: boolean }) {
  return (
    <span className="flex items-center gap-2.5" data-testid="wordmark">
      {mark ?? (
        <span className="rounded bg-brand-bar-badge px-2 py-0.5 text-lg font-extrabold tracking-wide text-primary-900">{LAYOUT_TEXT.logoName}</span>
      )}
      <span className={cn("min-w-0 leading-tight", logoOnlyOnMobile && "hidden md:block")}>
        <span className="block truncate text-base font-bold text-brand-bar-foreground">{LAYOUT_TEXT.systemName}</span>
        <span className="hidden truncate text-xs text-brand-bar-muted sm:block">{LAYOUT_TEXT.departmentName}</span>
      </span>
    </span>
  );
}
