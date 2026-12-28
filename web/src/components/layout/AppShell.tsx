"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { api } from "@/api/endpoints";
import { RequesterPickupOffers } from "@/features/requisitions/RequesterPickupOffers";
import { usePurchaseRequestTabCounts } from "@/features/purchase/status-counts";
import { useRequisitionTabCounts } from "@/features/requisitions/status-counts";
import { cn } from "@/lib/cn";
import { REQUESTER_STATUS_PATH, hasSidebar } from "@/lib/nav";
import { useAuth } from "@/providers/AuthProvider";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { OfficerSidebar } from "./OfficerSidebar";

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const main = useRef<HTMLElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const isOfficer = user?.role === "OFFICER";
  const isStaff = user ? hasSidebar(user.role) : false;
  const isCatalogue = pathname === "/requisitions/new";
  const isRequisitionReview = pathname === "/requisitions/new/review";
  const isRequisitionDetail = user?.role === "REQUESTER" && /^\/requisitions\/\d+\/?$/.test(pathname);
  const usesCatalogueSpacing = isCatalogue || isRequisitionReview;
  const footerScrolls = usesCatalogueSpacing || isRequisitionDetail;
  const isRequesterHistory = user?.role === "REQUESTER" && pathname === REQUESTER_STATUS_PATH;
  const requisitionCounts = useRequisitionTabCounts(isOfficer ? user?.id : undefined, null, { poll: pathname !== "/officer/requisitions" });
  const purchaseCounts = usePurchaseRequestTabCounts(isOfficer ? user?.id : undefined, null, { poll: true });
  const menuCounts = { REQUISITION: requisitionCounts.ALL, PURCHASE_REQUEST: purchaseCounts.ALL };

  useEffect(() => {
    if (workspace.current) workspace.current.scrollTop = 0;
    if (main.current) main.current.scrollTop = 0;
  }, [pathname]);

  useEffect(() => {
    if (user?.role !== "COURIER") return;
    const announcePresence = () => { void api.courierHeartbeat().catch(() => undefined); };
    announcePresence();
    const interval = window.setInterval(announcePresence, 30_000);
    window.addEventListener("focus", announcePresence);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", announcePresence);
    };
  }, [user?.id, user?.role]);

  if (!user) return null;

  return (
    <div className={cn(
      "app-shell flex h-dvh flex-col overflow-hidden pt-(--app-header-height)",
      sidebarCollapsed ? "[--officer-sidebar-width:4rem]" : "[--officer-sidebar-width:var(--app-sidebar-width)]",
    )}>
      <AppHeader user={user} logout={logout} counts={menuCounts} />
      {user.role === "REQUESTER" && <RequesterPickupOffers userId={user.id} />}
      {hasSidebar(user.role) && (
        <OfficerSidebar role={user.role} counts={menuCounts} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((value) => !value)} />
      )}
      <div
        ref={workspace}
        className={cn(
          "flex min-h-0 min-w-0 flex-1 flex-col",
          isStaff && "md:ml-(--officer-sidebar-width)",
          footerScrolls && "overflow-auto overscroll-contain",
          isCatalogue && "max-lg:scroll-pb-14",
          isRequesterHistory && "max-md:overflow-auto max-md:overscroll-contain",
        )}
      >
        <main
          id="main"
          ref={main}
          tabIndex={-1}
          className={cn(
            "flex w-full min-w-0 flex-1 flex-col",
            isStaff
              ? "officer-workspace @container/officer p-2.5 sm:p-3"
              : !isRequesterHistory && cn("px-(--app-page-gutter)", usesCatalogueSpacing ? "py-(--catalogue-offset)" : "py-5 sm:py-6"),
            isRequisitionDetail && "max-md:pt-0",
            !footerScrolls && "min-h-0 overflow-auto overscroll-contain",
            isRequesterHistory && "max-md:min-h-fit max-md:overflow-visible",
          )}
        >
          {children}
        </main>
        {!isStaff && <AppFooter className={isCatalogue ? "max-lg:mb-14" : undefined} />}
      </div>
    </div>
  );
}
