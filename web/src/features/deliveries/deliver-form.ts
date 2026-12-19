import type { HandoverPreference, HandoverResult } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";

export const MAX_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export interface DeliverFormValues {
  handoverResult: HandoverResult | null;
  dropSpot: string;
  note: string;
  photos: File[];
}

export type DeliverFormErrors = Partial<Record<"handoverResult" | "dropSpot" | "photos", string>>;

/** Same rules as POST /deliveries/{id}/deliver (checked again by the server). */
export function validateDeliverForm(values: DeliverFormValues, preference: HandoverPreference): DeliverFormErrors {
  const errors: DeliverFormErrors = {};
  if (!values.handoverResult) return { handoverResult: DELIVERIES_TEXT.handoverResultRequired };
  if (values.handoverResult === "LEFT_AT_SPOT") {
    if (preference !== "LEAVE_ALLOWED") errors.handoverResult = DELIVERIES_TEXT.leftNotAllowed;
    if (!values.dropSpot.trim()) errors.dropSpot = DELIVERIES_TEXT.dropSpotRequired;
    if (values.photos.length === 0) errors.photos = DELIVERIES_TEXT.photoRequired;
  }
  if (values.photos.length > MAX_PHOTOS) errors.photos = DELIVERIES_TEXT.photoTooMany;
  else if (values.photos.some((photo) => photo.size > MAX_PHOTO_BYTES)) errors.photos = DELIVERIES_TEXT.photoTooLarge;
  return errors;
}
