"use client";

import { LAYOUT_TEXT } from "@/constants/layout";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartNoAxesColumn, ClipboardList, Package, ShoppingCart, type LucideIcon } from "lucide-react";
import { MENU_BY_ROLE, isMenuActive } from "@/lib/nav";
import { Button } from "@/components/ui/shadcn/button";
import { Badge } from "@/components/ui/shadcn/badge";
import { Separator } from "@/components/ui/shadcn/separator";

const officerIcons: Partial<Record<string, LucideIcon>> = {
  "nav-officer-requisitions": ClipboardList,
  "nav-officer-purchases": ShoppingCart,
  "nav-officer-stock": Package,
  "nav-officer-report": ChartNoAxesColumn,
};

export function OfficerSidebar({ pendingCount }: { pendingCount: number }) {
  const pathname = usePathname();

  return (
    <aside
      className="fixed bottom-0 left-0 top-(--app-header-height) z-20 hidden w-(--app-sidebar-width) overflow-y-auto overscroll-contain border-r border-line bg-surface md:block"
      data-testid="officer-sidebar"
    >
      <nav
        aria-label={LAYOUT_TEXT.mainMenu}
        className="px-3 py-5 xl:px-4"
        data-testid="main-nav"
      >
        <p className="px-3 text-sm font-semibold text-muted">{LAYOUT_TEXT.officerWorkspace}</p>
        <Separator className="mb-3 mt-3" />
        <ul className="grid gap-1">
          {MENU_BY_ROLE.OFFICER.map((item) => {
            const active = isMenuActive(item, pathname);
            const Icon = officerIcons[item.testId];
            return (
              <li key={item.href}>
                <Button
                  asChild
                  variant="ghost"
                  className="w-full justify-start px-3 aria-[current=page]:bg-secondary aria-[current=page]:text-primary"
                >
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    data-testid={item.testId}
                  >
                    {Icon && <Icon aria-hidden />}
                    <span>{item.label}</span>
                    {item.badgeKey === "pendingRequisitions" && pendingCount > 0 && (
                      <Badge
                        variant="accent"
                        className="ml-auto tabular-nums"
                        data-testid="pending-count"
                        aria-label={LAYOUT_TEXT.pendingRequisitions(pendingCount)}
                      >
                        {pendingCount}
                      </Badge>
                    )}
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
