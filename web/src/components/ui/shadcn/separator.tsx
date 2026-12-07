"use client";

import type { ComponentProps } from "react";
import { Root } from "@radix-ui/react-separator";
import { cn } from "@/lib/shadcn-utils";

export function Separator({ className, orientation = "horizontal", decorative = true, ...props }: ComponentProps<typeof Root>) {
  return (
    <Root
      data-slot="separator"
      orientation={orientation}
      decorative={decorative}
      className={cn("shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px", className)}
      {...props}
    />
  );
}
