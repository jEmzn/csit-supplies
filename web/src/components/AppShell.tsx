"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { Role } from "@/api/types";
import { useAuth } from "@/providers/AuthProvider";
import { MENU_BY_ROLE, homePathFor, isMenuActive } from "@/lib/nav";
import { roleLabel } from "@/lib/labels";
import { cn } from "@/lib/cn";
import { NotificationBell } from "./NotificationBell";
import { Button } from "./ui/Button";

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5" data-testid="wordmark">
      <span className="rounded bg-accent-500 px-2 py-0.5 text-lg font-extrabold tracking-wide text-primary-900">CSIT</span>
      <span className="leading-tight">
        <span className="block whitespace-nowrap text-base font-bold text-white">ระบบจัดการวัสดุ</span>
        <span className="hidden text-xs text-primary-200 sm:block">ภาควิชาวิทยาการคอมพิวเตอร์และเทคโนโลยีสารสนเทศ</span>
      </span>
    </span>
  );
}

function usePendingCount(role: Role | undefined) {
  const { data } = useQuery({
    queryKey: ["requisitions", "pending-count"],
    queryFn: () => api.requisitions({ status: "PENDING", pageSize: 1 }),
    enabled: role === "OFFICER",
    refetchInterval: 30_000,
    select: (d) => d.total,
  });
  return role === "OFFICER" ? (data ?? 0) : 0;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  // menu is open only for the path it was opened on, so navigating closes it
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const menuOpen = openedOn === pathname;
  const pending = usePendingCount(user?.role);

  if (!user) return null;
  const menu = MENU_BY_ROLE[user.role];

  const navLinks = (mobile: boolean) =>
    menu.map((item) => {
      const active = isMenuActive(item, pathname);
      const badge = item.badgeKey === "pendingRequisitions" && pending > 0 ? pending : 0;
      return (
        <Link
          key={item.href}
          href={item.href}
          data-testid={item.testId}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex items-center gap-2 font-semibold transition-colors",
            mobile
              ? cn("min-h-12 rounded-md px-3", active ? "bg-primary-50 text-primary-800" : "text-ink hover:bg-primary-50")
              : cn(
                  "min-h-12 whitespace-nowrap border-b-[3px] px-4",
                  active ? "border-accent-500 text-primary-800" : "border-transparent text-ink hover:text-primary-700",
                ),
          )}
        >
          {item.label}
          {badge > 0 && (
            <span
              data-testid="pending-count"
              className="rounded-full bg-accent-500 px-2 text-sm font-bold text-primary-900"
              aria-label={`รอรับทราบ ${badge} ใบ`}
            >
              {badge}
            </span>
          )}
        </Link>
      );
    });

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-primary-800 text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-3 sm:px-4">
          <Link href={homePathFor(user.role)} className="min-w-0 rounded-md" aria-label="หน้าแรก">
            <Wordmark />
          </Link>
          <div className="flex items-center gap-1 sm:gap-3">
            <NotificationBell />
            <div className="hidden text-right leading-tight md:block" data-testid="user-info">
              <div className="text-sm font-semibold" data-testid="user-name">
                {user.name}
              </div>
              <div className="text-xs text-primary-200">{roleLabel(user.role)}</div>
            </div>
            <div className="hidden md:block">
              <Button variant="accent" size="sm" onClick={logout} data-testid="logout">
                ออกจากระบบ
              </Button>
            </div>
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-md hover:bg-white/10 md:hidden"
              aria-label={menuOpen ? "ปิดเมนู" : "เปิดเมนู"}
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
        <div className="h-1 bg-accent-500" aria-hidden />
      </header>

      {/* desktop nav */}
      <nav aria-label="เมนูหลัก" className="hidden border-b border-line bg-surface md:block" data-testid="main-nav">
        <div className="mx-auto flex max-w-6xl gap-1 px-4">{navLinks(false)}</div>
      </nav>

      {/* mobile nav */}
      {menuOpen && (
        <nav id="mobile-menu" aria-label="เมนูหลัก" className="border-b border-line bg-surface px-3 py-2 md:hidden" data-testid="mobile-nav">
          <div className="flex flex-col">{navLinks(true)}</div>
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-line px-3 pt-3">
            <div className="leading-tight">
              <div className="font-semibold" data-testid="user-name-mobile">
                {user.name}
              </div>
              <div className="text-sm text-muted">{roleLabel(user.role)}</div>
            </div>
            <Button variant="secondary" size="sm" onClick={logout} data-testid="logout-mobile">
              ออกจากระบบ
            </Button>
          </div>
        </nav>
      )}

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-4 sm:py-6">
        {children}
      </main>
      <footer className="border-t border-line py-4 text-center text-xs text-muted">
        ระบบ Demo สำหรับเก็บ feedback &middot; ภาควิชาวิทยาการคอมพิวเตอร์และเทคโนโลยีสารสนเทศ
      </footer>
    </div>
  );
}
