import type { Notification, Role } from "@/api/types";

export const HOME_BY_ROLE: Record<Role, string> = {
  REQUESTER: "/requisitions/new",
  OFFICER: "/officer/requisitions",
};

export const homePathFor = (role: Role) => HOME_BY_ROLE[role];

export interface MenuItem {
  href: string;
  label: string;
  testId: string;
  /** Path prefixes (besides href) that should highlight this item. */
  match?: string[];
  /** Path prefixes that must NOT highlight this item even if `match` hits. */
  exclude?: string[];
  badgeKey?: "pendingRequisitions";
}

export const MENU_BY_ROLE: Record<Role, MenuItem[]> = {
  REQUESTER: [
    { href: "/requisitions/new", label: "เบิกวัสดุ", testId: "nav-new-requisition", match: ["/requisitions/new"] },
    { href: "/requisitions/mine", label: "ใบเบิกของฉัน", testId: "nav-my-requisitions", match: ["/requisitions"], exclude: ["/requisitions/new"] },
    { href: "/purchase-requests/new", label: "แจ้งจัดซื้อเพิ่ม", testId: "nav-new-purchase" },
    { href: "/purchase-requests/mine", label: "คำขอจัดซื้อของฉัน", testId: "nav-my-purchases" },
  ],
  OFFICER: [
    { href: "/officer/requisitions", label: "ใบเบิกวัสดุ", testId: "nav-officer-requisitions", badgeKey: "pendingRequisitions" },
    { href: "/officer/purchase-requests", label: "คำขอจัดซื้อเพิ่ม", testId: "nav-officer-purchases" },
    { href: "/officer/stock", label: "ยอดคงเหลือ / รับเข้า", testId: "nav-officer-stock" },
    { href: "/officer/reports/monthly", label: "รายงานรายเดือน", testId: "nav-officer-report" },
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
      return `/requisitions/${n.refId}`;
    case "NEW_PURCHASE_REQUEST":
      return `/officer/purchase-requests/${n.refId}`;
    case "PURCHASE_REQUEST_DONE":
      return "/purchase-requests/mine";
    default:
      return "/";
  }
}
