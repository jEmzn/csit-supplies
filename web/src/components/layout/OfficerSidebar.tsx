"use client";

import { LAYOUT_TEXT } from "@/constants/layout";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarRange, ChartNoAxesColumn, ClipboardList, Gift, LayoutDashboard, Package, PanelLeftClose, PanelLeftOpen, ShoppingCart, Signature, Users, type LucideIcon } from "lucide-react";
import type { Role } from "@/api/types";
import { cn } from "@/lib/cn";
import { MENU_BY_ROLE, isMenuActive, type OfficerMenuCounts } from "@/lib/nav";
import { Button } from "@/components/ui/shadcn/button";
import { Badge } from "@/components/ui/shadcn/badge";
import { Separator } from "@/components/ui/shadcn/separator";

const officerIcons: Partial<Record<string, LucideIcon>> = {
  "nav-head-dashboard": LayoutDashboard,
  "nav-head-report": ChartNoAxesColumn,
  "nav-head-breakdown": Users,
  "nav-head-yearly": CalendarRange,
  "nav-officer-requisitions": ClipboardList,
  "nav-officer-purchases": ShoppingCart,
  "nav-officer-stock": Package,
  "nav-officer-report": ChartNoAxesColumn,
  "nav-officer-rewards": Gift,
  "nav-officer-signatures": Signature,
};

export function OfficerSidebar({ role, counts, collapsed, onToggle }: {
  role: Role;
  counts: OfficerMenuCounts;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const pathname = usePathname();
  const toggleLabel = collapsed ? LAYOUT_TEXT.expandSidebar : LAYOUT_TEXT.collapseSidebar;

  return (
    <aside
      className="fixed bottom-0 left-0 top-(--app-header-height) z-20 hidden w-(--officer-sidebar-width) overflow-y-auto overscroll-contain border-r border-line bg-surface md:block"
      data-testid="officer-sidebar"
    >
      <nav
        aria-label={LAYOUT_TEXT.mainMenu}
        className={cn("py-3", collapsed ? "px-2" : "px-3")}
        data-testid="main-nav"
      >
        <div className={cn("flex items-center", collapsed ? "justify-center" : "justify-between gap-2 px-1")}>
          <p className={collapsed ? "sr-only" : "pl-2 text-sm font-semibold text-muted"}>{role === "HEAD" ? LAYOUT_TEXT.headWorkspace : LAYOUT_TEXT.officerWorkspace}</p>
          <Button
            variant="ghost"
            size="icon"
            className="size-9 text-primary"
            title={toggleLabel}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            aria-controls="officer-menu-items"
            onClick={onToggle}
          >
            {collapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
          </Button>
        </div>
        <Separator className="my-2" />
        <ul id="officer-menu-items" className="grid gap-1">
          {MENU_BY_ROLE[role].map((item) => {
            const active = isMenuActive(item, pathname);
            const Icon = officerIcons[item.testId];
            const count = item.badgeKey ? counts[item.badgeKey] ?? 0 : 0;
            return (
              <li key={item.href}>
                <Button
                  asChild
                  variant="ghost"
                  className={cn(
                    "relative w-full aria-[current=page]:bg-secondary aria-[current=page]:text-primary",
                    collapsed ? "justify-center px-0" : "justify-start px-3",
                  )}
                >
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                    data-testid={item.testId}
                  >
                    {Icon && <Icon aria-hidden />}
                    <span className={collapsed ? "sr-only" : undefined}>{item.label}</span>
                    {count > 0 && (
                      <Badge
                        variant="accent"
                        className={cn("tabular-nums", collapsed ? "absolute top-0.5 right-0.5 min-w-4 px-1 py-0 text-[10px]" : "ml-auto")}
                        data-testid="nav-item-count"
                        aria-label={LAYOUT_TEXT.menuItemCount(count)}
                      >
                        {count}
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
