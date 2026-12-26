"use client";

import { LAYOUT_TEXT } from "@/constants/layout";
import Image from "next/image";
import Link from "next/link";
import type { User } from "@/api/types";
import { hasSidebar, homePathFor, type OfficerMenuCounts } from "@/lib/nav";
import { cn } from "@/lib/cn";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { AccountMenu } from "./AccountMenu";
import { RequesterNavigation } from "./RequesterNavigation";
import { Wordmark } from "./Wordmark";

export function AppHeader({ user, logout, counts }: {
  user: User;
  logout: () => void;
  counts: OfficerMenuCounts;
}) {
  // requester and courier share the header tabs; officer and head have a sidebar
  const hasHeaderTabs = !hasSidebar(user.role);

  return (
    <div className="fixed inset-x-0 top-0 z-40">
      <header className="h-(--app-header-height) bg-brand-bar text-brand-bar-foreground">
        <div className={cn(
          "flex h-full items-center justify-between gap-3 px-(--app-page-gutter)",
          hasHeaderTabs && "xl:grid xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]",
        )}>
          <Link href={homePathFor(user.role)} className="min-w-0 justify-self-start rounded-md" aria-label={LAYOUT_TEXT.home}>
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
          {!hasSidebar(user.role) && <RequesterNavigation role={user.role} />}
          <div className="flex items-center justify-self-end max-sm:gap-0 sm:gap-3">
            <NotificationBell />
            <AccountMenu user={user} logout={logout} counts={counts} />
          </div>
        </div>
      </header>
    </div>
  );
}
