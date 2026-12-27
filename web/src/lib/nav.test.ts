import { describe, expect, it } from "vitest";
import { MENU_BY_ROLE, homePathFor, isMenuActive, isPathAllowed, notificationHref, hasSidebar } from "./nav";

describe("role home pages and menus", () => {
  it("sends each role to its home page", () => {
    expect(homePathFor("REQUESTER")).toBe("/requisitions/new");
    expect(homePathFor("OFFICER")).toBe("/officer/requisitions");
    expect(homePathFor("COURIER")).toBe("/courier/deliveries");
    expect(homePathFor("HEAD")).toBe("/head/dashboard");
  });
  it("shows the role-specific menu (FR-03)", () => {
    expect(MENU_BY_ROLE.REQUESTER.map((m) => m.label)).toEqual(["เบิกวัสดุ", "ประวัติ", "แต้มสะสม", "โปรไฟล์"]);
    expect(MENU_BY_ROLE.OFFICER.map((m) => m.label)).toEqual(["รายงานวัสดุรายเดือน", "ใบเบิกวัสดุ", "คำขอจัดซื้อเพิ่ม", "คลังวัสดุ", "ของขวัญ", "จัดการลายเซ็น"]);
    expect(MENU_BY_ROLE.HEAD.map((m) => m.label)).toEqual(["ภาพรวม", "แยกตามผู้เบิก/สถานที่", "รายงานวัสดุรายเดือน", "รายงานรายปี"]);
  });
});

describe("sidebar layout", () => {
  it.each([
    ["REQUESTER", false],
    ["COURIER", false],
    ["OFFICER", true],
    ["HEAD", true],
  ] as const)("%s -> %s", (role, expected) => {
    expect(hasSidebar(role)).toBe(expected);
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
    expect(isPathAllowed("REQUESTER", "/points")).toBe(true);
    expect(isPathAllowed("REQUESTER", "/officer/rewards")).toBe(false);
    expect(isPathAllowed("OFFICER", "/officer/rewards")).toBe(true);
    expect(isPathAllowed("OFFICER", "/points")).toBe(false);
    expect(isPathAllowed("COURIER", "/courier/deliveries/9")).toBe(true);
    expect(isPathAllowed("COURIER", "/requisitions/new")).toBe(false);
    expect(isPathAllowed("COURIER", "/officer/requisitions")).toBe(false);
    expect(isPathAllowed("REQUESTER", "/courier/deliveries")).toBe(false);
    expect(isPathAllowed("OFFICER", "/courier/deliveries")).toBe(false);
    expect(isPathAllowed("OFFICER", "/head/dashboard")).toBe(false);
    expect(isPathAllowed("COURIER", "/head/dashboard")).toBe(false);
    expect(isPathAllowed("HEAD", "/courier/deliveries")).toBe(false);
  });
  it("the department head only opens /head pages", () => {
    expect(isPathAllowed("HEAD", "/head/dashboard")).toBe(true);
    expect(isPathAllowed("HEAD", "/head/reports/monthly")).toBe(true);
    expect(isPathAllowed("HEAD", "/officer/stock")).toBe(false);
    expect(isPathAllowed("HEAD", "/requisitions/new")).toBe(false);
    expect(isPathAllowed("REQUESTER", "/head/dashboard")).toBe(false);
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
    ["RECEIPT_CONFIRMED_BY_OFFICER", "/requisitions/9"],
    ["RECEIPT_CONFIRMED_BY_REQUESTER", "/officer/requisitions/9"],
    ["SUPPLY_REVIEW_REMINDER", "/requisitions/9"],
  ] as const)("%s -> %s", (type, href) => {
    expect(notificationHref({ type, refId: 9 })).toBe(href);
  });
});
