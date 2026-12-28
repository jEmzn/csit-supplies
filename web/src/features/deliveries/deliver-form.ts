import type { HandoverMethod } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export interface DeliverFormValues {
  note: string;
  photo: File | null;
}

export type DeliverFormErrors = Partial<Record<"photos", string>>;

/**
 * "ข้อมูลการส่งมอบครบถ้วนหรือไม่" (BR-D7) — same rules as POST /deliveries/{id}/deliver
 * (checked again by the server): DROP_OFF needs 1 photo, HAND_OVER takes none.
 */
export function validateDeliverForm(values: DeliverFormValues, method: HandoverMethod): DeliverFormErrors {
  if (method === "HAND_OVER") return {};
  if (!values.photo?.size) return { photos: DELIVERIES_TEXT.photoRequired };
  if (values.photo.size > MAX_PHOTO_BYTES) return { photos: DELIVERIES_TEXT.photoTooLarge };
  return {};
}
