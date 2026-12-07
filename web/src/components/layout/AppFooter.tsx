import { LAYOUT_TEXT } from "@/constants/layout";
export function AppFooter() {
  return (
    <footer className="shrink-0 border-t border-line py-4 text-center text-xs text-muted">
      {LAYOUT_TEXT.footer}
    </footer>
  );
}
