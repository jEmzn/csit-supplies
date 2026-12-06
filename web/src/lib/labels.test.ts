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
  requisitionStatusShortLabel,
  requisitionTypeLabel,
  roleLabel,
} from "./labels";

describe("enum -> Thai label mapping (01-domain.md section 2)", () => {
  it("maps Role", () => {
    expect(roleLabel("REQUESTER")).toBe("ผู้เบิก");
    expect(roleLabel("OFFICER")).toBe("เจ้าหน้าที่พัสดุ");
  });

  it("maps RequisitionType", () => {
    expect(requisitionTypeLabel("ROOM_ACTIVITY")).toBe("ใช้ในห้องและกิจกรรม");
    expect(requisitionTypeLabel("OFFICIAL")).toBe("ใช้ในราชการ");
  });

  it("maps RequisitionStatus", () => {
    expect(requisitionStatusLabel("PENDING")).toBe("รอรับทราบ");
    expect(requisitionStatusLabel("ACKNOWLEDGED")).toBe("รับทราบแล้ว (กำลังจัดเตรียม)");
    expect(requisitionStatusLabel("PREPARED")).toBe("จัดเตรียมเสร็จสิ้น (มารับของได้)");
    expect(requisitionStatusLabel("CANCELLED")).toBe("ยกเลิกแล้ว");
    expect(requisitionStatusShortLabel("ACKNOWLEDGED")).toBe("รับทราบแล้ว");
  });

  it("maps PurchaseRequestStatus", () => {
    expect(purchaseStatusLabel("PENDING")).toBe("รอดำเนินการ");
    expect(purchaseStatusLabel("DONE")).toBe("ดำเนินการเสร็จสิ้น");
  });

  it("has a Thai label for every NotificationType", () => {
    expect(Object.keys(NOTIFICATION_TYPE_LABEL)).toHaveLength(6);
    expect(notificationTypeLabel("NEW_PURCHASE_REQUEST")).toBe("คำขอจัดซื้อใหม่");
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
