import { COMMON_TEXT } from "@/constants/common";
import { LAYOUT_TEXT } from "@/constants/layout";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import type { Notification, Role } from "@/api/types";

export const HOME_BY_ROLE: Record<Role, string> = {
  REQUESTER: "/requisitions/new",
  OFFICER: "/officer/requisitions",
};

export const homePathFor = (role: Role) => HOME_BY_ROLE[role];
export const REQUESTER_STATUS_PATH = "/requisitions/status";
export const REQUESTER_PROFILE_PATH = "/profile";
export const REQUISITION_SIGNATURES_PATH = "/officer/requisition-signatures";

export function requesterStatusPath(tab: "requisitions" | "purchases" = "requisitions") {
  return tab === "purchases" ? `${REQUESTER_STATUS_PATH}?tab=purchases` : REQUESTER_STATUS_PATH;
}

export function purchaseRequestFormPath(materialId?: string) {
  return `${HOME_BY_ROLE.REQUESTER}?purchase=${encodeURIComponent(materialId || "new")}`;
}

export type OfficerMenuCounts = Partial<Record<"REQUISITION" | "PURCHASE_REQUEST", number>>;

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
    { href: REQUESTER_PROFILE_PATH, label: LAYOUT_TEXT.profile, testId: "nav-profile" },
  ],
  OFFICER: [
    { href: "/officer/reports/monthly", label: COMMON_TEXT.monthlyReport, testId: "nav-officer-report" },
    { href: "/officer/requisitions", label: COMMON_TEXT.officerRequisitions, testId: "nav-officer-requisitions", badgeKey: "REQUISITION" },
    { href: "/officer/purchase-requests", label: COMMON_TEXT.purchaseRequests, testId: "nav-officer-purchases", badgeKey: "PURCHASE_REQUEST" },
    { href: "/officer/stock", label: COMMON_TEXT.stock, testId: "nav-officer-stock" },
    { href: REQUISITION_SIGNATURES_PATH, label: REQUISITIONS_TEXT.signatureSettings, testId: "nav-officer-signatures" },
  ],
};

/** Whether `pathname` is reachable by `role` (route guard). Public pages: /login. */
export function isPathAllowed(role: Role, pathname: string): boolean {
  const isOfficerArea = pathname === "/officer" || pathname.startsWith("/officer/");
  return role === "OFFICER" ? isOfficerArea : !isOfficerArea;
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
      return `/officer/requisitions/${n.refId}`;
    case "REQUISITION_ACKNOWLEDGED":
    case "REQUISITION_PREPARED":
    case "REQUISITION_AUTO_CREATED":
      return `/requisitions/${n.refId}`;
    case "NEW_PURCHASE_REQUEST":
      return `/officer/purchase-requests/${n.refId}`;
    case "PURCHASE_REQUEST_DONE":
      return requesterStatusPath("purchases");
    default:
      return "/";
  }
}
