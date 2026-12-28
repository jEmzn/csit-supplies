import { COMMON_TEXT } from "./common";
import type {
  DeliverySlot,
  FulfillmentMethod,
  HandoverMethod,
  FundSource,
  NotificationType,
  PurchaseRequestStatus,
  RedemptionStatus,
  RequisitionStatus,
  RequisitionType,
  Role,
} from "@/api/types";

/** Enum -> Thai label tables (01-domain.md section 2). No English enum string may reach the UI. */
export const ROLE_LABEL: Record<Role, string> = {
  REQUESTER: COMMON_TEXT.requester,
  OFFICER: "เจ้าหน้าที่พัสดุ",
  COURIER: "ผู้จัดส่งวัสดุ",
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
  ASSIGNED: "ผู้จัดส่งรับงานแล้ว",
  OUT_FOR_DELIVERY: "กำลังจัดส่ง",
  DELIVERED: "จัดส่งแล้ว",
  RECEIVED: "รับวัสดุแล้ว",
  CANCELLED: COMMON_TEXT.cancel,
};

/** PREPARED of a DELIVERY requisition = waiting in the delivery queue. */
export const PREPARED_FOR_DELIVERY_LABEL = "จัดเตรียมเสร็จสิ้น (รอจัดส่ง)";

export const FULFILLMENT_METHOD_LABEL: Record<FulfillmentMethod, string> = {
  PICKUP: "มารับเอง",
  DELIVERY: "ให้จัดส่ง",
};

export const DELIVERY_SLOT_LABEL: Record<DeliverySlot, string> = {
  MORNING: "ช่วงเช้า",
  AFTERNOON: "ช่วงบ่าย",
  ANY: "ไม่ระบุช่วงเวลา",
};

export const HANDOVER_METHOD_LABEL: Record<HandoverMethod, string> = {
  HAND_OVER: "ส่งถึงมือ",
  DROP_OFF: "วางไว้ ณ จุดที่ระบุ",
};


export const PURCHASE_STATUS_LABEL: Record<PurchaseRequestStatus, string> = {
  PENDING: "รอดำเนินการ",
  IN_PROGRESS: "กำลังดำเนินการ",
  DONE: "เสร็จสิ้น",
  CANCELLED: COMMON_TEXT.cancel,
};

export const REDEMPTION_STATUS_LABEL: Record<RedemptionStatus, string> = {
  PENDING: "รอรับของ",
  HANDED_OVER: "มอบแล้ว",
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
  NEW_DELIVERY_JOB: "งานจัดส่งใหม่",
  DELIVERY_STARTED: "เริ่มจัดส่งแล้ว",
  DELIVERED: "จัดส่งแล้ว",
  RECEIPT_CONFIRMED_BY_OFFICER: "รอคุณยืนยันการรับวัสดุ",
  RECEIPT_CONFIRMED_BY_REQUESTER: "ผู้เบิกยืนยันการรับวัสดุ",
  SUPPLY_REVIEW_REMINDER: "รีวิวการเบิกครั้งนี้",
  PICKUP_POINTS: "แต้มมารับเอง",
  NEW_REDEMPTION: "มีการแลกของขวัญ",
  REDEMPTION_HANDED_OVER: "ได้รับของขวัญแล้ว",
  REDEMPTION_CANCELLED: "ยกเลิกการแลกของขวัญ",
};
