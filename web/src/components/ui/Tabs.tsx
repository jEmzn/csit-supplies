import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface TabItem<T extends string> {
  value: T;
  label: ReactNode;
  testId?: string;
}

/** Horizontally scrollable tab strip (works at 360px). */
export function Tabs<T extends string>({ items, value, onChange, label }: { items: TabItem<T>[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1 pb-px">
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            role="tab"
            type="button"
            aria-selected={active}
            data-testid={it.testId}
            onClick={() => onChange(it.value)}
            className={cn(
              "min-h-11 shrink-0 whitespace-nowrap border-b-[3px] px-3 py-2 text-base font-semibold transition-colors",
              active ? "border-accent-500 text-primary-800" : "border-transparent text-muted hover:text-primary-800",
            )}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}
