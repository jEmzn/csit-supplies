import { describe, expect, it } from "vitest";
import { MENU_BY_ROLE, homePathFor, isMenuActive, isPathAllowed, notificationHref } from "./nav";

describe("role home pages and menus", () => {
  it("sends each role to its home page", () => {
    expect(homePathFor("REQUESTER")).toBe("/requisitions/new");
    expect(homePathFor("OFFICER")).toBe("/officer/requisitions");
    expect(homePathFor("COURIER")).toBe("/courier/deliveries");
  });
  it("shows the role-specific menu (FR-03)", () => {
    expect(MENU_BY_ROLE.REQUESTER.map((m) => m.label)).toEqual(["เบิกวัสดุ", "ประวัติ", "โปรไฟล์"]);
    expect(MENU_BY_ROLE.OFFICER.map((m) => m.label)).toEqual(["รายงานวัสดุรายเดือน", "ใบเบิกวัสดุ", "คำขอจัดซื้อเพิ่ม", "คลังวัสดุ", "จัดการลายเซ็น"]);
  });
});

describe("route guard", () => {
  it("requester cannot open officer pages; officer cannot open requester pages", () => {
    expect(isPathAllowed("REQUESTER", "/officer/reports/monthly")).toBe(false);
    expect(isPathAllowed("REQUESTER", "/officer")).toBe(false);
    expect(isPathAllowed("REQUESTER", "/requisitions/new")).toBe(true);
    expect(isPathAllowed("REQUESTER", "/purchase-requests/mine")).toBe(true);
    expect(isPathAllowed("OFFICER", "/officer/stock")).toBe(true);
    expect(isPathAllowed("OFFICER", "/requisitions/new")).toBe(false);
    expect(isPathAllowed("COURIER", "/courier/deliveries/9")).toBe(true);
    expect(isPathAllowed("COURIER", "/requisitions/new")).toBe(false);
    expect(isPathAllowed("COURIER", "/officer/requisitions")).toBe(false);
    expect(isPathAllowed("REQUESTER", "/courier/deliveries")).toBe(false);
    expect(isPathAllowed("OFFICER", "/courier/deliveries")).toBe(false);
  });
});

describe("menu highlighting", () => {
  const [newReq, mine] = MENU_BY_ROLE.REQUESTER;
  it("keeps 'เบิกวัสดุ' and 'ประวัติ' distinct", () => {
    expect(isMenuActive(newReq, "/requisitions/new/review")).toBe(true);
    expect(isMenuActive(mine, "/requisitions/new/review")).toBe(false);
    expect(isMenuActive(mine, "/requisitions/7")).toBe(true);
    expect(isMenuActive(mine, "/requisitions/mine")).toBe(true);
    expect(isMenuActive(newReq, "/requisitions/7")).toBe(false);
  });
});

describe("notification navigation by type (01-domain.md)", () => {
  it.each([
    ["NEW_REQUISITION", "/officer/requisitions/9"],
    ["REQUISITION_CANCELLED", "/officer/requisitions/9"],
    ["REQUISITION_ACKNOWLEDGED", "/requisitions/9"],
    ["REQUISITION_PREPARED", "/requisitions/9"],
    ["NEW_PURCHASE_REQUEST", "/officer/purchase-requests/9"],
    ["PURCHASE_REQUEST_DONE", "/requisitions/status?tab=purchases"],
    ["REQUISITION_AUTO_CREATED", "/requisitions/9"],
  ] as const)("%s -> %s", (type, href) => {
    expect(notificationHref({ type, refId: 9 })).toBe(href);
  });
});
