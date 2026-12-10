import { LAYOUT_TEXT } from "@/constants/layout";
import { cn } from "@/lib/cn";

export function AppFooter({ className }: { className?: string }) {
  return (
    <footer className={cn("shrink-0 border-t border-line px-(--app-page-gutter) py-4 text-center text-xs text-muted", className)}>
      {LAYOUT_TEXT.footer}
    </footer>
  );
}
