import type { CreateRequisitionRequest, FulfillmentMethod, HandoverMethod } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { OTHER_LOCATION, type RequisitionDraftHeader } from "./cart";
import { isPastDate, todayBangkok } from "./date";

/* ---------- how the requester receives the materials (UC-03 delivery extension) ---------- */

export interface FulfillmentDraft {
  method: FulfillmentMethod;
  /** delivery room id, "OTHER" for a typed place, or null when nothing chosen. */
  room: number | typeof OTHER_LOCATION | null;
  otherLocation: string;
  /** "YYYY-MM-DD" (Bangkok calendar date) or "" */
  date: string;
  startTime: string;
  endTime: string;
  handoverMethod: HandoverMethod;
  note: string;
}

export const EMPTY_FULFILLMENT: FulfillmentDraft = {
  method: "PICKUP",
  room: null,
  otherLocation: "",
  date: "",
  startTime: "",
  endTime: "",
  handoverMethod: "HAND_OVER",
  note: "",
};

export type FulfillmentErrors = Partial<Record<"room" | "otherLocation" | "date" | "startTime" | "endTime", string>>;

const CLOCK_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

/**
 * Switching to DELIVERY: the delivery place defaults to the usage place of the requisition
 * (room or typed place) unless the requester has already chosen one.
 */
export function withDeliveryDefaults(current: FulfillmentDraft, header: RequisitionDraftHeader): FulfillmentDraft {
  if (current.room !== null || header.type !== "ROOM_ACTIVITY" || header.room === null) {
    return { ...current, method: "DELIVERY" };
  }
  return { ...current, method: "DELIVERY", room: header.room, otherLocation: header.otherLocation };
}

export function validateFulfillment(draft: FulfillmentDraft, today: string = todayBangkok()): FulfillmentErrors {
  if (draft.method === "PICKUP") return {};
  const errors: FulfillmentErrors = {};
  if (draft.room === null) errors.room = DELIVERIES_TEXT.deliveryPlaceRequired;
  else if (draft.room === OTHER_LOCATION && !draft.otherLocation.trim()) errors.otherLocation = DELIVERIES_TEXT.deliveryPlaceRequired;
  if (!draft.date) errors.date = DELIVERIES_TEXT.deliveryDateRequired;
  else if (isPastDate(draft.date, today)) errors.date = DELIVERIES_TEXT.deliveryDatePast;
  if (!CLOCK_TIME.test(draft.startTime)) errors.startTime = DELIVERIES_TEXT.deliveryStartTimeRequired;
  if (!CLOCK_TIME.test(draft.endTime)) errors.endTime = DELIVERIES_TEXT.deliveryEndTimeRequired;
  else if (!errors.startTime && draft.endTime <= draft.startTime) errors.endTime = DELIVERIES_TEXT.deliveryTimeOrder;
  return errors;
}

/** `fulfillmentMethod` + `delivery` of POST /requisitions. */
export function buildFulfillment(draft: FulfillmentDraft): Pick<CreateRequisitionRequest, "fulfillmentMethod" | "delivery"> {
  if (draft.method === "PICKUP") return { fulfillmentMethod: "PICKUP", delivery: null };
  const room = typeof draft.room === "number" ? draft.room : null;
  return {
    fulfillmentMethod: "DELIVERY",
    delivery: {
      roomId: room,
      otherLocation: room === null ? draft.otherLocation.trim() : null,
      date: draft.date,
      slot: draft.startTime < "12:00" ? "MORNING" : "AFTERNOON",
      startTime: draft.startTime,
      endTime: draft.endTime,
      handoverMethod: draft.handoverMethod,
      note: draft.note.trim() || null,
    },
  };
}
