import { COMMON_TEXT } from "@/constants/common";
import { NOTIFICATION_TYPE_LABEL, PREPARED_FOR_DELIVERY_LABEL, PURCHASE_STATUS_LABEL, REQUISITION_STATUS_LABEL, REQUISITION_TYPE_LABEL, ROLE_LABEL } from "@/constants/status-labels";

export { NOTIFICATION_TYPE_LABEL, PURCHASE_STATUS_LABEL, REQUISITION_STATUS_LABEL, REQUISITION_TYPE_LABEL, ROLE_LABEL };

const FALLBACK = COMMON_TEXT.unavailable;

function pick<K extends string>(table: Record<K, string>, key: string | null | undefined): string {
  if (key == null) return FALLBACK;
  return (table as Record<string, string>)[key] ?? FALLBACK;
}

export const roleLabel = (v: string | null | undefined) => pick(ROLE_LABEL, v);
export const requisitionTypeLabel = (v: string | null | undefined) => pick(REQUISITION_TYPE_LABEL, v);
export const requisitionStatusLabel = (v: string | null | undefined) => pick(REQUISITION_STATUS_LABEL, v);
/** Status label that reads "จัดเตรียมเสร็จสิ้น (รอจัดส่ง)" for a prepared DELIVERY requisition. */
export const requisitionStatusText = (status: string | null | undefined, fulfillmentMethod?: string | null) =>
  status === "PREPARED" && fulfillmentMethod === "DELIVERY" ? PREPARED_FOR_DELIVERY_LABEL : requisitionStatusLabel(status);
export const purchaseStatusLabel = (v: string | null | undefined) => pick(PURCHASE_STATUS_LABEL, v);
export const notificationTypeLabel = (v: string | null | undefined) => pick(NOTIFICATION_TYPE_LABEL, v);
