"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, History, PackagePlus, Truck } from "lucide-react";
import { LAYOUT_TEXT } from "@/constants/layout";
import { cn } from "@/lib/cn";
import { COURIER_HISTORY_PATH, isMenuActive, MENU_BY_ROLE, REQUESTER_STATUS_PATH } from "@/lib/nav";

const ICONS = { [REQUESTER_STATUS_PATH]: ClipboardList, [COURIER_HISTORY_PATH]: History } as const;

/** Two-tab navigation of the requester (and the courier, `role="COURIER"`). */
export function RequesterNavigation({ placement = "sidebar", role = "REQUESTER" }: { placement?: "sidebar" | "header"; role?: "REQUESTER" | "COURIER" }) {
  const pathname = usePathname();
  const belowHeader = placement === "header";

  return (
    <nav
      aria-label={LAYOUT_TEXT.mainMenu}
      data-testid={belowHeader ? "requester-header-nav" : "main-nav"}
      className={cn(
        "shrink-0 grid-cols-2",
        belowHeader
          ? "grid w-full border-b border-line bg-surface md:hidden"
          : "hidden max-w-(--requester-sidebar-width) gap-1 rounded-lg border border-line bg-primary-50 p-1 shadow-card md:grid",
      )}
    >
      {MENU_BY_ROLE[role].map((item) => {
        const active = isMenuActive(item, pathname);
        const Icon = ICONS[item.href as keyof typeof ICONS] ?? (role === "COURIER" ? Truck : PackagePlus);
        return (
          <Link
            key={item.href}
            href={item.href}
            data-testid={belowHeader ? `${item.testId}-mobile` : item.testId}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-w-0 items-center justify-center gap-1.5 px-1.5 py-1.5 text-center text-sm font-semibold leading-tight transition-colors",
              belowHeader
                ? cn("min-h-11 border-b-2 bg-surface text-primary-800 focus-visible:-outline-offset-4", active ? "border-b-accent-500 font-bold" : "border-b-transparent")
                : cn("min-h-10 flex-col rounded-md", active ? "bg-primary-800 text-white shadow-card" : "text-primary-800 hover:bg-surface"),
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
