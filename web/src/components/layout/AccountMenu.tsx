"use client";

import { LAYOUT_TEXT } from "@/constants/layout";
import { useId, useState } from "react";
import { LogOut, UserRound } from "lucide-react";
import type { User } from "@/api/types";
import { roleLabel } from "@/lib/labels";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { Button } from "@/components/ui/shadcn/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/shadcn/dropdown-menu";
import { Separator } from "@/components/ui/shadcn/separator";
import { cn } from "@/lib/cn";

export function AccountMenu({ user, logout, showMobileAccount }: { user: User; logout: () => void; showMobileAccount: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const role = roleLabel(user.role);
  const accountId = useId();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" aria-label={LAYOUT_TEXT.accountMenu} aria-describedby={`${accountId}-name ${accountId}-role`} data-testid="user-menu-toggle" className="hidden px-3 text-white hover:bg-white/10 hover:text-white md:inline-flex">
            <span className="min-w-0 text-right">
              <span id={`${accountId}-name`} className="block max-w-24 truncate text-sm leading-tight sm:max-w-48" data-testid="user-name">{user.name}</span>
              <span id={`${accountId}-role`} className="block whitespace-nowrap text-xs font-normal leading-tight text-primary-200">{role}</span>
            </span>
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-white/60 sm:size-9" aria-hidden>
              <UserRound />
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel className="px-2 py-2" data-testid="user-info">
            <div className="font-semibold">{user.name}</div>
            <div className="text-xs text-muted">{role}</div>
          </DropdownMenuLabel>
          <Separator className="my-1" />
          <DropdownMenuItem onSelect={() => setConfirm(true)} data-testid="logout" className="text-danger-700">
            <LogOut className="size-4" aria-hidden />
            {LAYOUT_TEXT.logOut}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {showMobileAccount && (
        <div className={cn("md:hidden", user.role !== "REQUESTER" && "mt-2 border-t border-line pt-2")} data-testid="mobile-user-info">
          <div className="flex min-w-0 items-center gap-3 px-3 py-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-primary-800" aria-hidden>
              <UserRound className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block break-words font-semibold text-ink">{user.name}</span>
              <span className="block text-xs text-muted">{role}</span>
            </span>
          </div>
          <Button variant="ghost" className="w-full justify-start px-3 text-danger-700 hover:bg-danger-50 hover:text-danger-700" onClick={() => setConfirm(true)} data-testid="mobile-logout">
            <LogOut aria-hidden />
            {LAYOUT_TEXT.logOut}
          </Button>
        </div>
      )}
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
