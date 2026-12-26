"use client";

import { LAYOUT_TEXT } from "@/constants/layout";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { LogOut, Menu, UserRound, X } from "lucide-react";
import type { User } from "@/api/types";
import { roleLabel } from "@/lib/labels";
import { hasSidebar, isMenuActive, MENU_BY_ROLE, type OfficerMenuCounts } from "@/lib/nav";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { Badge } from "@/components/ui/shadcn/badge";
import { Button } from "@/components/ui/shadcn/button";
import { Dialog, DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogTitle, DialogTrigger } from "@/components/ui/shadcn/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/shadcn/dropdown-menu";
import { Separator } from "@/components/ui/shadcn/separator";
import { cn } from "@/lib/cn";
import { requesterMenuIcons } from "./requester-menu-icons";

export function AccountMenu({ user, logout, counts }: {
  user: User;
  logout: () => void;
  counts: OfficerMenuCounts;
}) {
  const pathname = usePathname();
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const role = roleLabel(user.role);
  const accountId = useId();
  // requester and courier share the header tabs, account links and drawer icons
  const hasHeaderTabs = !hasSidebar(user.role);
  const items = MENU_BY_ROLE[user.role];
  const drawerOpen = openedOn === pathname;

  useEffect(() => {
    if (!drawerOpen || typeof window.matchMedia !== "function") return;
    const desktop = window.matchMedia(hasHeaderTabs ? "(min-width: 80rem)" : "(min-width: 48rem)");
    function closeOnDesktop() {
      if (desktop.matches) setOpenedOn(null);
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [drawerOpen, hasHeaderTabs]);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" aria-label={LAYOUT_TEXT.accountMenu} aria-describedby={`${accountId}-name ${accountId}-role`} data-testid="user-menu-toggle" className={cn("hidden px-3 text-brand-bar-foreground hover:bg-brand-bar-foreground/10 hover:text-brand-bar-foreground", hasHeaderTabs ? "xl:inline-flex" : "md:inline-flex")}>
            <span className="min-w-0 text-right">
              <span id={`${accountId}-name`} className="block max-w-24 truncate text-sm leading-tight sm:max-w-48" data-testid="user-name">{user.name}</span>
              <span id={`${accountId}-role`} className="block whitespace-nowrap text-xs font-normal leading-tight text-brand-bar-muted">{role}</span>
            </span>
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-brand-bar-foreground/60 sm:size-9" aria-hidden>
              <UserRound />
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="rounded-sm">
          <DropdownMenuLabel className="px-2 py-2" data-testid="user-info">
            <div className="font-semibold">{user.name}</div>
            <div className="text-xs text-muted">{role}</div>
          </DropdownMenuLabel>
          <Separator className="my-1" />
          {hasHeaderTabs && (
            <>
              {items.map((item) => {
                const Icon = requesterMenuIcons[item.testId];
                return (
                  <DropdownMenuItem key={item.href} asChild>
                    <Link href={item.href} aria-current={isMenuActive(item, pathname) ? "page" : undefined}>
                      {Icon && <Icon className="size-4" aria-hidden />}
                      {item.label}
                    </Link>
                  </DropdownMenuItem>
                );
              })}
              <Separator className="my-1" />
            </>
          )}
          <DropdownMenuItem onSelect={() => setConfirm(true)} data-testid="logout" className="text-danger-700">
            <LogOut className="size-4" aria-hidden />
            {LAYOUT_TEXT.logOut}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={drawerOpen} onOpenChange={(open) => setOpenedOn(open ? pathname : null)}>
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={cn("text-brand-bar-foreground hover:bg-brand-bar-foreground/10 hover:text-brand-bar-foreground [&_svg]:size-6", hasHeaderTabs ? "xl:hidden" : "md:hidden")}
            aria-label={LAYOUT_TEXT.openMenu}
            data-testid="menu-toggle"
          >
            <Menu aria-hidden />
          </Button>
        </DialogTrigger>
        <DialogPortal>
          <DialogOverlay className="motion-safe:data-[state=open]:animate-[account-backdrop-enter_300ms_ease-out_both] motion-safe:data-[state=closed]:animate-[account-backdrop-exit_220ms_ease-in_both]" />
          <DialogContent
            placement="right"
            aria-describedby={undefined}
            data-testid="mobile-menu"
            className="border-brand-bar-foreground/15 bg-brand-bar text-brand-bar-foreground data-[state=closed]:pointer-events-none motion-safe:data-[state=open]:animate-[account-drawer-enter_300ms_cubic-bezier(0.22,1,0.36,1)_both] motion-safe:data-[state=closed]:animate-[account-drawer-exit_220ms_ease-in_both]"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-brand-bar-foreground/15 px-4 py-2">
              <DialogTitle className="text-brand-bar-foreground">{LAYOUT_TEXT.mainMenu}</DialogTitle>
              <DialogClose asChild>
                <Button variant="ghost" size="icon" aria-label={LAYOUT_TEXT.closeMenu} className="text-brand-bar-foreground hover:bg-brand-bar-foreground/10 hover:text-brand-bar-foreground">
                  <X aria-hidden />
                </Button>
              </DialogClose>
            </div>
            <div className="flex shrink-0 items-center gap-3 border-b border-brand-bar-foreground/15 px-4 py-3" data-testid="mobile-user-info">
              <span className="grid size-9 shrink-0 place-items-center rounded-full border border-brand-bar-foreground/30" aria-hidden>
                <UserRound className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="wrap-break-word font-semibold">{user.name}</p>
                <p className="text-xs text-brand-bar-muted">{role}</p>
              </div>
            </div>
            <nav aria-label={LAYOUT_TEXT.mainMenu} className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-3" data-testid="mobile-nav">
              {items.map((item) => {
                const Icon = hasHeaderTabs ? requesterMenuIcons[item.testId] : undefined;
                const badge = item.badgeKey ? counts[item.badgeKey] ?? 0 : 0;
                return (
                  <DialogClose key={item.href} asChild>
                    <Link
                      href={item.href}
                      aria-current={isMenuActive(item, pathname) ? "page" : undefined}
                      className="flex min-h-11 items-center gap-2 rounded-sm px-3 font-semibold text-brand-bar-muted transition-colors hover:bg-brand-bar-foreground/10 hover:text-brand-bar-foreground aria-[current=page]:bg-brand-bar-foreground/15 aria-[current=page]:text-brand-bar-foreground"
                      data-testid={`${item.testId}-mobile`}
                    >
                      {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
                      {item.label}
                      {badge > 0 && <Badge variant="accent" className="ms-auto bg-brand-bar-badge" aria-label={LAYOUT_TEXT.menuItemCount(badge)}>{badge}</Badge>}
                    </Link>
                  </DialogClose>
                );
              })}
            </nav>
            <div className="shrink-0 border-t border-brand-bar-foreground/15 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button variant="ghost" className="w-full justify-start px-3 text-brand-bar-danger hover:bg-brand-bar-foreground/10 hover:text-brand-bar-foreground" onClick={() => setConfirm(true)} data-testid="mobile-logout">
                <LogOut aria-hidden />
                {LAYOUT_TEXT.logOut}
              </Button>
            </div>
          </DialogContent>
        </DialogPortal>
      </Dialog>
      <ConfirmModal
        open={confirm}
        title={LAYOUT_TEXT.confirmLogOutTitle}
        message={LAYOUT_TEXT.confirmLogOutBody}
        confirmLabel={LAYOUT_TEXT.logOut}
        cancelLabel={LAYOUT_TEXT.staySignedIn}
        tone="danger"
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          logout();
        }}
      />
    </>
  );
}
