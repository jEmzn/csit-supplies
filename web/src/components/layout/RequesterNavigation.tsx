"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LAYOUT_TEXT } from "@/constants/layout";
import { cn } from "@/lib/cn";
import { isMenuActive, MENU_BY_ROLE } from "@/lib/nav";
import { requesterMenuIcons } from "./requester-menu-icons";

/** Header tabs of the requester (and the courier, `role="COURIER"`). */
export function RequesterNavigation({ role = "REQUESTER" }: { role?: "REQUESTER" | "COURIER" }) {
  const pathname = usePathname();
  const items = MENU_BY_ROLE[role];

  return (
    <nav
      aria-label={LAYOUT_TEXT.mainMenu}
      data-testid="requester-header-nav"
      // four tabs touch the department name at 1280 px with the wide gap
      className={cn("hidden h-full items-center justify-center whitespace-nowrap xl:flex", items.length > 3 ? "gap-2 2xl:gap-6" : "gap-6")}
    >
      {items.map((item) => {
        const active = isMenuActive(item, pathname);
        const Icon = requesterMenuIcons[item.testId];
        return (
          <Link
            key={item.href}
            href={item.href}
            data-testid={item.testId}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-11 items-center gap-1.5 border-b-2 px-1 pt-0.5 text-sm font-semibold transition-colors focus-visible:-outline-offset-2 sm:px-2 md:text-base",
              active ? "border-nav-indicator text-brand-bar-foreground" : "border-transparent text-brand-bar-muted hover:border-brand-bar-foreground/40 hover:text-brand-bar-foreground",
            )}
          >
            {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
