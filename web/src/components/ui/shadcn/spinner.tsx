import { COMMON_TEXT } from "@/constants/common";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/shadcn-utils";

export function Spinner({ className, ...props }: ComponentProps<typeof LoaderCircle>) {
  return <LoaderCircle data-slot="spinner" role="status" aria-label={COMMON_TEXT.loading} className={cn("size-4 animate-spin", className)} {...props} />;
}
