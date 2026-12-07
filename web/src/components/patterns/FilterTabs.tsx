"use client";

import type { ReactNode } from "react";
import { Tabs as TabsRoot, TabsContent, TabsList, TabsTrigger } from "@/components/ui/shadcn/tabs";

export interface TabItem<T extends string> {
  value: T;
  label: ReactNode;
  testId?: string;
}

export function Tabs<T extends string>({ items, value, onChange, label, children }: {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  children?: ReactNode;
}) {
  return (
    <TabsRoot className="flex min-h-0 flex-1 flex-col" value={value} onValueChange={(next) => {
      const item = items.find((entry) => entry.value === next);
      if (item) onChange(item.value);
    }}>
      <TabsList className="shrink-0" aria-label={label}>
        {items.map((item) => (
          <TabsTrigger value={item.value} key={item.value} data-testid={item.testId}>
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {items.map((item) => (
        <TabsContent key={item.value} value={item.value} className="min-h-0 flex-1 flex-col data-[state=active]:flex">
          {item.value === value ? children : null}
        </TabsContent>
      ))}
    </TabsRoot>
  );
}
