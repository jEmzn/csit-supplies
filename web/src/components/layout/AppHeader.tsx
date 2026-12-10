"use client";

import { LAYOUT_TEXT } from "@/constants/layout";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { User } from "@/api/types";
import { MENU_BY_ROLE, homePathFor, isMenuActive, type OfficerMenuCounts } from "@/lib/nav";
import { cn } from "@/lib/cn";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { AccountMenu } from "./AccountMenu";
import { Wordmark } from "./Wordmark";

export function AppHeader({ user, logout, counts, hasMobileNavigation }: {
  user: User;
  logout: () => void;
  counts: OfficerMenuCounts;
  hasMobileNavigation: boolean;
}) {
  const pathname = usePathname();
  // menu is open only for the path it was opened on, so navigating closes it
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const menuOpen = openedOn === pathname;
  const isOfficer = user.role === "OFFICER";
  const officerNavLinks = () =>
    MENU_BY_ROLE.OFFICER.map((item) => {
      const active = isMenuActive(item, pathname);
      const badge = item.badgeKey ? counts[item.badgeKey] ?? 0 : 0;
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={() => setOpenedOn(null)}
          data-testid={item.testId}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex min-h-12 items-center gap-2 rounded-md px-3 font-semibold transition-colors",
            active ? "bg-primary-50 text-primary-800" : "text-ink hover:bg-primary-50",
          )}
        >
          {item.label}
          {badge > 0 && (
            <span
              data-testid="nav-item-count"
              className="rounded-full bg-accent-500 px-2 text-sm font-bold text-primary-900"
              aria-label={LAYOUT_TEXT.menuItemCount(badge)}
            >
              {badge}
            </span>
          )}
        </Link>
      );
    });

  return (
    <div className="fixed inset-x-0 top-0 z-40">
      <header className={cn(
        "h-(--app-header-height) border-b-4 border-accent-500 bg-primary-800 text-white",
        hasMobileNavigation && "max-md:border-b-0",
      )}>
        <div className="flex h-full items-center justify-between gap-3 px-(--app-page-gutter)">
          <Link href={homePathFor(user.role)} className="min-w-0 rounded-md" aria-label={LAYOUT_TEXT.home} onClick={() => setOpenedOn(null)}>
            <Wordmark
              logoOnlyOnMobile
              mark={
                <Image
                  src="/CSIT-logo.png"
                  alt={LAYOUT_TEXT.logoName}
                  width={300}
                  height={90}
                  unoptimized
                  className="h-auto w-24 shrink-0 md:w-28"
                />
              }
            />
          </Link>
          <div className="flex items-center gap-1 sm:gap-3">
            <NotificationBell />
            <div
              id="mobile-menu"
              className={cn(
                "absolute inset-x-0 top-(--app-header-height) max-h-[calc(100dvh-var(--app-header-height))] overflow-y-auto overscroll-contain border-b border-line bg-surface px-(--app-page-gutter) py-2 md:static md:block md:max-h-none md:overflow-visible md:border-0 md:bg-transparent md:p-0",
                !menuOpen && "hidden",
              )}
            >
              {menuOpen && isOfficer && (
                <nav aria-label={LAYOUT_TEXT.mainMenu} className="flex flex-col md:hidden" data-testid="mobile-nav">
                  {officerNavLinks()}
                </nav>
              )}
              <AccountMenu user={user} logout={logout} showMobileAccount={menuOpen} />
            </div>
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-md hover:bg-white/10 md:hidden"
              aria-label={menuOpen ? LAYOUT_TEXT.closeMenu : LAYOUT_TEXT.openMenu}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setOpenedOn(menuOpen ? null : pathname)}
              data-testid="menu-toggle"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
              </svg>
            </button>
          </div>
        </div>
      </header>

    </div>
  );
}
