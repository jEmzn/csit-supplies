import { describe, expect, it } from "vitest";
import {
  NOTIFICATION_TYPE_LABEL,
  PURCHASE_STATUS_LABEL,
  REQUISITION_STATUS_LABEL,
  REQUISITION_TYPE_LABEL,
  ROLE_LABEL,
  notificationTypeLabel,
  purchaseStatusLabel,
  requisitionStatusLabel,
  requisitionTypeLabel,
  roleLabel,
} from "./labels";

describe("enum -> Thai label mapping (01-domain.md section 2)", () => {
  it("maps Role", () => {
    expect(roleLabel("REQUESTER")).toBe("ผู้เบิก");
    expect(roleLabel("OFFICER")).toBe("เจ้าหน้าที่พัสดุ");
  });

  it("maps RequisitionType", () => {
    expect(requisitionTypeLabel("ROOM_ACTIVITY")).toBe("เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม");
    expect(requisitionTypeLabel("OFFICIAL")).toBe("เพื่อใช้ในงานราชการ");
  });

  it("maps RequisitionStatus", () => {
    expect(requisitionStatusLabel("PENDING")).toBe("ยังไม่ได้จัดเตรียม");
    expect(requisitionStatusLabel("ACKNOWLEDGED")).toBe("กำลังจัดเตรียม");
    expect(requisitionStatusLabel("PREPARED")).toBe("จัดเตรียมเสร็จสิ้น");
    expect(requisitionStatusLabel("CANCELLED")).toBe("ยกเลิก");
  });

  it("maps PurchaseRequestStatus", () => {
    expect(purchaseStatusLabel("PENDING")).toBe("รอดำเนินการ");
    expect(purchaseStatusLabel("IN_PROGRESS")).toBe("กำลังดำเนินการ");
    expect(purchaseStatusLabel("DONE")).toBe("เสร็จสิ้น");
  });

  it("has a Thai label for every NotificationType", () => {
    expect(Object.keys(NOTIFICATION_TYPE_LABEL)).toHaveLength(10);
    expect(notificationTypeLabel("NEW_PURCHASE_REQUEST")).toBe("คำขอจัดซื้อเพิ่มใหม่");
  });

  it("falls back to a dash for unknown / empty values instead of leaking enum text", () => {
    expect(requisitionStatusLabel("WHATEVER")).toBe("-");
    expect(requisitionStatusLabel(null)).toBe("-");
    expect(roleLabel(undefined)).toBe("-");
  });

  it("never exposes an English enum string in any label", () => {
    const all = [
      ...Object.values(ROLE_LABEL),
      ...Object.values(REQUISITION_TYPE_LABEL),
      ...Object.values(REQUISITION_STATUS_LABEL),
      ...Object.values(PURCHASE_STATUS_LABEL),
      ...Object.values(NOTIFICATION_TYPE_LABEL),
    ];
    for (const label of all) expect(label).not.toMatch(/[A-Z_]{4,}/);
  });
});
