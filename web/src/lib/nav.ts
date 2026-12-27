import { COMMON_TEXT } from "@/constants/common";
import { DASHBOARD_TEXT } from "@/constants/dashboard";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { LAYOUT_TEXT } from "@/constants/layout";
import { POINTS_TEXT } from "@/constants/points";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import type { Notification, Role } from "@/api/types";

export const HOME_BY_ROLE: Record<Role, string> = {
  REQUESTER: "/requisitions/new",
  OFFICER: "/officer/requisitions",
  COURIER: "/courier/deliveries",
  HEAD: "/head/dashboard",
};

export const homePathFor = (role: Role) => HOME_BY_ROLE[role];
export const REQUESTER_STATUS_PATH = "/requisitions/status";
export const POINTS_PATH = "/points";
export const OFFICER_REWARDS_PATH = "/officer/rewards";
export const REQUESTER_PROFILE_PATH = "/profile";
export const REQUISITION_SIGNATURES_PATH = "/officer/requisition-signatures";
export const COURIER_DELIVERIES_PATH = "/courier/deliveries";
export const COURIER_HISTORY_PATH = "/courier/deliveries/history";

export function requesterStatusPath(tab: "requisitions" | "purchases" = "requisitions") {
  return tab === "purchases" ? `${REQUESTER_STATUS_PATH}?tab=purchases` : REQUESTER_STATUS_PATH;
}

export function purchaseRequestFormPath(materialId?: string) {
  return `${HOME_BY_ROLE.REQUESTER}?purchase=${encodeURIComponent(materialId || "new")}`;
}

export type OfficerMenuCounts = Partial<Record<"REQUISITION" | "PURCHASE_REQUEST" | "REDEMPTION", number>>;

export interface MenuItem {
  href: string;
  label: string;
  testId: string;
  /** Path prefixes (besides href) that should highlight this item. */
  match?: string[];
  /** Path prefixes that must NOT highlight this item even if `match` hits. */
  exclude?: string[];
  badgeKey?: keyof OfficerMenuCounts;
}

export const MENU_BY_ROLE: Record<Role, MenuItem[]> = {
  REQUESTER: [
    { href: "/requisitions/new", label: COMMON_TEXT.newRequisition, testId: "nav-new-requisition", match: ["/requisitions/new"] },
    { href: REQUESTER_STATUS_PATH, label: COMMON_TEXT.itemStatus, testId: "nav-item-status", match: ["/requisitions", "/purchase-requests"], exclude: ["/requisitions/new", "/purchase-requests/new"] },
    { href: POINTS_PATH, label: POINTS_TEXT.menu, testId: "nav-points" },
    { href: REQUESTER_PROFILE_PATH, label: LAYOUT_TEXT.profile, testId: "nav-profile" },
  ],
  OFFICER: [
    { href: "/officer/reports/monthly", label: COMMON_TEXT.monthlyReport, testId: "nav-officer-report" },
    { href: "/officer/requisitions", label: COMMON_TEXT.officerRequisitions, testId: "nav-officer-requisitions", badgeKey: "REQUISITION" },
    { href: "/officer/purchase-requests", label: COMMON_TEXT.purchaseRequests, testId: "nav-officer-purchases", badgeKey: "PURCHASE_REQUEST" },
    { href: "/officer/stock", label: COMMON_TEXT.stock, testId: "nav-officer-stock" },
    { href: OFFICER_REWARDS_PATH, label: POINTS_TEXT.officerMenu, testId: "nav-officer-rewards", badgeKey: "REDEMPTION" },
    { href: REQUISITION_SIGNATURES_PATH, label: REQUISITIONS_TEXT.signatureSettings, testId: "nav-officer-signatures" },
  ],
  COURIER: [
    { href: COURIER_DELIVERIES_PATH, label: DELIVERIES_TEXT.navQueue, testId: "nav-courier-deliveries", exclude: [COURIER_HISTORY_PATH] },
    { href: COURIER_HISTORY_PATH, label: DELIVERIES_TEXT.navHistory, testId: "nav-courier-history" },
  ],
  HEAD: [
    { href: "/head/dashboard", label: DASHBOARD_TEXT.menu, testId: "nav-head-dashboard" },
    { href: "/head/breakdown", label: DASHBOARD_TEXT.breakdownMenu, testId: "nav-head-breakdown" },
    { href: "/head/reports/monthly", label: COMMON_TEXT.monthlyReport, testId: "nav-head-report" },
    { href: "/head/reports/yearly", label: DASHBOARD_TEXT.yearlyMenu, testId: "nav-head-yearly" },
  ],
};

/** Roles that work in the sidebar layout; the others (REQUESTER, COURIER) use the header tabs. */
export const hasSidebar = (role: Role): role is "OFFICER" | "HEAD" => role === "OFFICER" || role === "HEAD";

/** Path prefix that belongs to each role (REQUESTER owns everything outside the other areas). */
const AREA_BY_ROLE: Partial<Record<Role, string>> = { OFFICER: "/officer", COURIER: "/courier", HEAD: "/head" };

/** Whether `pathname` is reachable by `role` (route guard). Public pages: /login. */
export function isPathAllowed(role: Role, pathname: string): boolean {
  const inArea = (area: string) => pathname === area || pathname.startsWith(`${area}/`);
  const own = AREA_BY_ROLE[role];
  if (own) return inArea(own);
  // requester: everything outside the other roles' areas
  return !Object.values(AREA_BY_ROLE).some(inArea);
}

export function isMenuActive(item: MenuItem, pathname: string): boolean {
  const under = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
  if (item.exclude?.some(under)) return false;
  const prefixes = [item.href, ...(item.match ?? [])];
  return prefixes.some(under);
}

/** Where a notification leads (01-domain.md NotificationType table). */
export function notificationHref(n: Pick<Notification, "type" | "refId">): string {
  switch (n.type) {
    case "NEW_REQUISITION":
    case "REQUISITION_CANCELLED":
    case "RECEIPT_CONFIRMED_BY_REQUESTER":
      return `/officer/requisitions/${n.refId}`;
    case "REQUISITION_ACKNOWLEDGED":
    case "REQUISITION_PREPARED":
    case "REQUISITION_AUTO_CREATED":
      return `/requisitions/${n.refId}`;
    case "NEW_PURCHASE_REQUEST":
      return `/officer/purchase-requests/${n.refId}`;
    case "PURCHASE_REQUEST_DONE":
      return requesterStatusPath("purchases");
    case "NEW_DELIVERY_JOB":
      return `${COURIER_DELIVERIES_PATH}/${n.refId}`;
    case "DELIVERY_STARTED":
    case "DELIVERED":
    case "RECEIPT_CONFIRMED_BY_OFFICER":
    case "SUPPLY_REVIEW_REMINDER":
    case "PICKUP_POINTS":
      return `/requisitions/${n.refId}`;
    case "NEW_REDEMPTION":
      return OFFICER_REWARDS_PATH;
    case "REDEMPTION_HANDED_OVER":
    case "REDEMPTION_CANCELLED":
      return `${POINTS_PATH}?tab=redemptions`;
    default:
      return "/";
  }
}
