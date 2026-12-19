import type { CreateRequisitionRequest, DeliverySlot, FulfillmentMethod, HandoverPreference } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import type { RequisitionDraftHeader } from "./cart";
import { isPastDate, todayBangkok } from "./date";

/* ---------- how the requester receives the materials (UC-03 delivery extension) ---------- */

/** The delivery place is always the usage place of the requisition, so it is not part of this draft. */
export interface FulfillmentDraft {
  method: FulfillmentMethod;
  /** "YYYY-MM-DD" (Bangkok calendar date) or "" */
  date: string;
  slot: DeliverySlot;
  handoverPreference: HandoverPreference;
  note: string;
}

export const EMPTY_FULFILLMENT: FulfillmentDraft = {
  method: "PICKUP",
  date: "",
  slot: "ANY",
  handoverPreference: "HAND_ONLY",
  note: "",
};

export type FulfillmentErrors = Partial<Record<"method" | "date", string>>;

/** Only requisitions with a usage place (OFFICIAL has none) can be delivered. */
export const canDeliver = (header: Pick<RequisitionDraftHeader, "type">) => header.type !== "OFFICIAL";

export function validateFulfillment(draft: FulfillmentDraft, header: Pick<RequisitionDraftHeader, "type">, today: string = todayBangkok()): FulfillmentErrors {
  if (draft.method === "PICKUP") return {};
  const errors: FulfillmentErrors = {};
  if (!canDeliver(header)) errors.method = DELIVERIES_TEXT.officialCannotDeliver;
  if (!draft.date) errors.date = DELIVERIES_TEXT.deliveryDateRequired;
  else if (isPastDate(draft.date, today)) errors.date = DELIVERIES_TEXT.deliveryDatePast;
  return errors;
}

/** `fulfillmentMethod` + `delivery` of POST /requisitions. */
export function buildFulfillment(draft: FulfillmentDraft): Pick<CreateRequisitionRequest, "fulfillmentMethod" | "delivery"> {
  if (draft.method === "PICKUP") return { fulfillmentMethod: "PICKUP", delivery: null };
  return {
    fulfillmentMethod: "DELIVERY",
    delivery: {
      date: draft.date,
      slot: draft.slot,
      handoverPreference: draft.handoverPreference,
      note: draft.note.trim() || null,
    },
  };
}
