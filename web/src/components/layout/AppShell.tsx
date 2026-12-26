"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useParams, usePathname } from "next/navigation";
import { usePurchaseRequestTabCounts } from "@/features/purchase/status-counts";
import { useRequisitionTabCounts } from "@/features/requisitions/status-counts";
import { cn } from "@/lib/cn";
import { REQUESTER_STATUS_PATH, hasSidebar } from "@/lib/nav";
import { useAuth } from "@/providers/AuthProvider";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { OfficerSidebar } from "./OfficerSidebar";
import { RequesterNavigation } from "./RequesterNavigation";

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const { id } = useParams<{ id?: string }>();
  const main = useRef<HTMLElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const isOfficer = user?.role === "OFFICER";
  const isStaff = user ? hasSidebar(user.role) : false;
  const footerScrolls = pathname === "/requisitions/new";
  const isRequisitionReview = pathname === "/requisitions/new/review";
  const mobilePageScrolls = !isStaff && (pathname === REQUESTER_STATUS_PATH || isRequisitionReview);
  const isRequesterDetail = Boolean(id) && (pathname.startsWith("/requisitions/") || pathname.startsWith("/purchase-requests/"));
  const showRequesterNav = !isStaff && !footerScrolls && !mobilePageScrolls && !isRequesterDetail;
  const requisitionCounts = useRequisitionTabCounts(isOfficer ? user?.id : undefined, null, { poll: pathname !== "/officer/requisitions" });
  const purchaseCounts = usePurchaseRequestTabCounts(isOfficer ? user?.id : undefined, null, { poll: true });
  const menuCounts = { REQUISITION: requisitionCounts.ALL, PURCHASE_REQUEST: purchaseCounts.ALL };

  useEffect(() => {
    if (workspace.current) workspace.current.scrollTop = 0;
    if (main.current) main.current.scrollTop = 0;
  }, [pathname]);

  if (!user) return null;

  return (
    <div className={cn(
      "app-shell flex h-dvh flex-col overflow-hidden pt-(--app-header-height)",
      sidebarCollapsed ? "[--officer-sidebar-width:4rem]" : "[--officer-sidebar-width:var(--app-sidebar-width)]",
    )}>
      <AppHeader user={user} logout={logout} counts={menuCounts} />
      {isStaff && (
        <OfficerSidebar role={user.role} counts={menuCounts} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((value) => !value)} />
      )}
      <div
        ref={workspace}
        className={cn(
          "flex min-h-0 min-w-0 flex-1 flex-col",
          isStaff && "md:ml-(--officer-sidebar-width)",
          footerScrolls && "overflow-auto overscroll-contain pb-14 lg:pb-0",
          mobilePageScrolls && "max-md:overflow-auto max-md:overscroll-contain",
        )}
      >
        <main
          id="main"
          ref={main}
          tabIndex={-1}
          className={cn(
            "flex w-full min-w-0 flex-1 flex-col px-3 py-5 sm:px-4 sm:py-6",
            !footerScrolls && "min-h-0 overflow-auto overscroll-contain",
            mobilePageScrolls && "max-md:min-h-fit max-md:overflow-visible",
            isStaff && "officer-workspace @container/officer md:px-6",
          )}
        >
          {showRequesterNav ? (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 md:flex-row md:gap-5">
              <div className="w-full shrink-0 self-start md:sticky md:top-6 md:w-(--requester-sidebar-width)">
                <RequesterNavigation />
              </div>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
            </div>
          ) : children}
        </main>
        <AppFooter />
      </div>
    </div>
  );
}
