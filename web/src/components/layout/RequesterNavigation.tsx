"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, PackagePlus } from "lucide-react";
import { LAYOUT_TEXT } from "@/constants/layout";
import { cn } from "@/lib/cn";
import { isMenuActive, MENU_BY_ROLE, REQUESTER_STATUS_PATH } from "@/lib/nav";

export function RequesterNavigation() {
  const pathname = usePathname();

  return (
    <nav
      aria-label={LAYOUT_TEXT.mainMenu}
      data-testid="main-nav"
      className="grid shrink-0 grid-cols-2 gap-1 rounded-lg border border-line bg-primary-50 p-1 md:max-w-(--requester-sidebar-width) md:shadow-card"
    >
      {MENU_BY_ROLE.REQUESTER.map((item) => {
        const active = isMenuActive(item, pathname);
        const Icon = item.href === REQUESTER_STATUS_PATH ? ClipboardList : PackagePlus;
        return (
          <Link
            key={item.href}
            href={item.href}
            data-testid={item.testId}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-10 items-center justify-center gap-1.5 rounded-md px-1.5 py-1.5 text-center text-sm font-semibold leading-tight transition-colors md:flex-col",
              active ? "bg-primary-800 text-white shadow-card" : "text-primary-800 hover:bg-surface",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
