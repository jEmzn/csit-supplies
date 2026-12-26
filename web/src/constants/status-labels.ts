import { COMMON_TEXT } from "./common";
import type {
  FundSource,
  NotificationType,
  PurchaseRequestStatus,
  RequisitionStatus,
  RequisitionType,
  Role,
} from "@/api/types";

/** Enum -> Thai label tables (01-domain.md section 2). No English enum string may reach the UI. */
export const ROLE_LABEL: Record<Role, string> = {
  REQUESTER: COMMON_TEXT.requester,
  OFFICER: "เจ้าหน้าที่พัสดุ",
  HEAD: "หัวหน้าภาควิชา",
};

/** แหล่งเงินที่ใช้จ่ายค่าวัสดุ (เจ้าหน้าที่พัสดุเลือกตอนรับทราบใบเบิก) */
export const FUND_SOURCE_LABEL: Record<FundSource, string> = {
  STATE_BUDGET: "งบประมาณแผ่นดิน",
  REVENUE: "เงินรายได้",
};
export const FUND_SOURCE_HINT: Record<FundSource, string> = {
  STATE_BUDGET: "งบที่รัฐบาลจัดสรรผ่านมหาวิทยาลัยและคณะ",
  REVENUE: "เงินที่คณะจัดสรรให้ภาควิชา",
};
export const FUND_SOURCES: FundSource[] = ["STATE_BUDGET", "REVENUE"];

export const REQUISITION_TYPE_LABEL: Record<RequisitionType, string> = {
  ROOM_ACTIVITY: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม",
  OFFICIAL: "เพื่อใช้ในงานราชการ",
};

export const REQUISITION_STATUS_LABEL: Record<RequisitionStatus, string> = {
  PENDING: "ยังไม่ได้จัดเตรียม",
  ACKNOWLEDGED: "กำลังจัดเตรียม",
  PREPARED: "จัดเตรียมเสร็จสิ้น",
  CANCELLED: COMMON_TEXT.cancel,
};

export const PURCHASE_STATUS_LABEL: Record<PurchaseRequestStatus, string> = {
  PENDING: "รอดำเนินการ",
  IN_PROGRESS: "กำลังดำเนินการ",
  DONE: "เสร็จสิ้น",
  CANCELLED: COMMON_TEXT.cancel,
};

export const NOTIFICATION_TYPE_LABEL: Record<NotificationType, string> = {
  NEW_REQUISITION: "ใบเบิกวัสดุใหม่",
  REQUISITION_CANCELLED: "ยกเลิกใบเบิกวัสดุ",
  REQUISITION_ACKNOWLEDGED: "รับทราบใบเบิก",
  REQUISITION_PREPARED: REQUISITION_STATUS_LABEL.PREPARED,
  NEW_PURCHASE_REQUEST: "คำขอจัดซื้อเพิ่มใหม่",
  PURCHASE_REQUEST_DONE: "คำขอจัดซื้อเพิ่มเสร็จสิ้น",
  REQUISITION_AUTO_CREATED: "ระบบสร้างใบเบิกวัสดุให้",
};
