"use client";

import type { ReactNode } from "react";
import { Tabs as TabsRoot, TabsContent, TabsList, TabsTrigger } from "@/components/ui/shadcn/tabs";

export interface TabItem<T extends string> {
  value: T;
  label: ReactNode;
  testId?: string;
}

export function Tabs<T extends string>({ items, value, onChange, label, actions, children }: {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const list = (
    <TabsList className={actions ? "min-w-0 flex-1 border-0" : "shrink-0"} aria-label={label}>
      {items.map((item) => (
        <TabsTrigger value={item.value} key={item.value} data-testid={item.testId}>
          {item.label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
  return (
    <TabsRoot className="flex min-h-0 flex-1 flex-col" value={value} onValueChange={(next) => {
      const item = items.find((entry) => entry.value === next);
      if (item) onChange(item.value);
    }}>
      {actions ? <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line">{list}{actions}</div> : list}
      {items.map((item) => (
        <TabsContent key={item.value} value={item.value} className="min-h-0 flex-1 flex-col data-[state=active]:flex">
          {item.value === value ? children : null}
        </TabsContent>
      ))}
    </TabsRoot>
  );
}
