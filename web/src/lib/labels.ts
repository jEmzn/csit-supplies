import type {
  NotificationType,
  PurchaseRequestStatus,
  RequisitionStatus,
  RequisitionType,
  Role,
} from "@/api/types";

/** Enum -> Thai label tables (01-domain.md section 2). No English enum string may reach the UI. */
export const ROLE_LABEL: Record<Role, string> = {
  REQUESTER: "ผู้เบิก",
  OFFICER: "เจ้าหน้าที่พัสดุ",
};

export const REQUISITION_TYPE_LABEL: Record<RequisitionType, string> = {
  ROOM_ACTIVITY: "ใช้ในห้องและกิจกรรม",
  OFFICIAL: "ใช้ในราชการ",
};

export const REQUISITION_STATUS_LABEL: Record<RequisitionStatus, string> = {
  PENDING: "รอรับทราบ",
  ACKNOWLEDGED: "รับทราบแล้ว (กำลังจัดเตรียม)",
  PREPARED: "จัดเตรียมเสร็จสิ้น (มารับของได้)",
  CANCELLED: "ยกเลิกแล้ว",
};

/** Short labels for tabs / filters. */
export const REQUISITION_STATUS_SHORT_LABEL: Record<RequisitionStatus, string> = {
  PENDING: "รอรับทราบ",
  ACKNOWLEDGED: "รับทราบแล้ว",
  PREPARED: "จัดเตรียมเสร็จสิ้น",
  CANCELLED: "ยกเลิก",
};

export const PURCHASE_STATUS_LABEL: Record<PurchaseRequestStatus, string> = {
  PENDING: "รอดำเนินการ",
  DONE: "ดำเนินการเสร็จสิ้น",
};

export const NOTIFICATION_TYPE_LABEL: Record<NotificationType, string> = {
  NEW_REQUISITION: "ใบเบิกใหม่",
  REQUISITION_CANCELLED: "ยกเลิกใบเบิก",
  REQUISITION_ACKNOWLEDGED: "รับทราบใบเบิก",
  REQUISITION_PREPARED: "จัดเตรียมเสร็จสิ้น",
  NEW_PURCHASE_REQUEST: "คำขอจัดซื้อใหม่",
  PURCHASE_REQUEST_DONE: "คำขอจัดซื้อเสร็จสิ้น",
};

const FALLBACK = "-";

function pick<K extends string>(table: Record<K, string>, key: string | null | undefined): string {
  if (key == null) return FALLBACK;
  return (table as Record<string, string>)[key] ?? FALLBACK;
}

export const roleLabel = (v: string | null | undefined) => pick(ROLE_LABEL, v);
export const requisitionTypeLabel = (v: string | null | undefined) => pick(REQUISITION_TYPE_LABEL, v);
export const requisitionStatusLabel = (v: string | null | undefined) => pick(REQUISITION_STATUS_LABEL, v);
export const requisitionStatusShortLabel = (v: string | null | undefined) =>
  pick(REQUISITION_STATUS_SHORT_LABEL, v);
export const purchaseStatusLabel = (v: string | null | undefined) => pick(PURCHASE_STATUS_LABEL, v);
export const notificationTypeLabel = (v: string | null | undefined) => pick(NOTIFICATION_TYPE_LABEL, v);
