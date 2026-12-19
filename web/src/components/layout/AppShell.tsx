"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useParams, usePathname } from "next/navigation";
import { usePurchaseRequestTabCounts } from "@/features/purchase/status-counts";
import { useRequisitionTabCounts } from "@/features/requisitions/status-counts";
import { cn } from "@/lib/cn";
import { REQUESTER_STATUS_PATH } from "@/lib/nav";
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
  const footerScrolls = pathname === "/requisitions/new";
  const isRequisitionReview = pathname === "/requisitions/new/review";
  const mobilePageScrolls = !isOfficer && (pathname === REQUESTER_STATUS_PATH || isRequisitionReview);
  const isRequesterDetail = Boolean(id) && (pathname.startsWith("/requisitions/") || pathname.startsWith("/purchase-requests/") || pathname.startsWith("/courier/deliveries/"));
  const tabRole = user?.role === "COURIER" ? "COURIER" : "REQUESTER";
  const hasRequesterNavigation = !isOfficer && !isRequisitionReview && !isRequesterDetail;
  const showRequesterSidebar = hasRequesterNavigation && !footerScrolls && !mobilePageScrolls;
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
      <AppHeader user={user} logout={logout} counts={menuCounts} hasMobileNavigation={hasRequesterNavigation} />
      {hasRequesterNavigation && <RequesterNavigation placement="header" role={tabRole} />}
      {isOfficer && (
        <OfficerSidebar counts={menuCounts} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((value) => !value)} />
      )}
      <div
        ref={workspace}
        className={cn(
          "flex min-h-0 min-w-0 flex-1 flex-col",
          isOfficer && "md:ml-(--officer-sidebar-width)",
          footerScrolls && "overflow-auto overscroll-contain max-lg:scroll-pb-14",
          mobilePageScrolls && "max-md:overflow-auto max-md:overscroll-contain",
        )}
      >
        <main
          id="main"
          ref={main}
          tabIndex={-1}
          className={cn(
            "flex w-full min-w-0 flex-1 flex-col px-(--app-page-gutter) py-5 sm:py-6",
            !footerScrolls && "min-h-0 overflow-auto overscroll-contain",
            mobilePageScrolls && "max-md:min-h-fit max-md:overflow-visible",
            isOfficer && "officer-workspace @container/officer",
          )}
        >
          {showRequesterSidebar ? (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 md:flex-row md:gap-5">
              <div className="hidden shrink-0 self-start md:sticky md:top-6 md:block md:w-(--requester-sidebar-width)">
                <RequesterNavigation role={tabRole} />
              </div>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
            </div>
          ) : children}
        </main>
        <AppFooter className={footerScrolls ? "max-lg:mb-14" : undefined} />
      </div>
    </div>
  );
}
