import type { CreateRequisitionRequest, FulfillmentMethod, HandoverMethod } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import type { RequisitionDraftHeader } from "./cart";
import { formatThaiDateTime, todayBangkok } from "./date";

/* ---------- how the requester receives the materials (UC-03 delivery extension) ---------- */

export interface FulfillmentDraft {
  method: FulfillmentMethod;
  schedule: "NORMAL" | "ADVANCE";
  /** Explicit delivery room; null uses the current requisition room, if any. */
  room: number | null;
  /** "YYYY-MM-DD" (Bangkok calendar date) or "" */
  date: string;
  startTime: string;
  endTime: string;
  handoverMethod: HandoverMethod;
  note: string;
}

export const MINUTE_MS = 60_000;

const bangkokClock = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDeliveryArrival(arrival: Date, now: Date = new Date()): string {
  return todayBangkok(arrival) === todayBangkok(now)
    ? `${bangkokClock.format(arrival)} น.`
    : formatThaiDateTime(arrival);
}

export function formatDeliveryEta(minutes: number, arrival: Date, now: Date = new Date()): string {
  return DELIVERIES_TEXT.deliveryEta(minutes, formatDeliveryArrival(arrival, now));
}

export const EMPTY_FULFILLMENT: FulfillmentDraft = {
  method: "PICKUP",
  schedule: "NORMAL",
  room: null,
  date: "",
  startTime: "",
  endTime: "",
  handoverMethod: "HAND_OVER",
  note: "",
};

export type FulfillmentErrors = Partial<Record<"room" | "date" | "startTime" | "endTime", string>>;

const CLOCK_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function resolveDeliveryRoom(room: FulfillmentDraft["room"], header: RequisitionDraftHeader): number | null {
  return room ?? (header.type === "ROOM_ACTIVITY" && typeof header.room === "number" ? header.room : null);
}

export function validateFulfillment(draft: FulfillmentDraft, today: string = todayBangkok()): FulfillmentErrors {
  if (draft.method === "PICKUP") return {};
  const errors: FulfillmentErrors = {};
  if (draft.room === null) errors.room = DELIVERIES_TEXT.deliveryPlaceRequired;
  if (draft.schedule === "NORMAL") return errors;
  if (!draft.date) errors.date = DELIVERIES_TEXT.deliveryDateRequired;
  else if (draft.date <= today) errors.date = DELIVERIES_TEXT.advanceStartsTomorrow;
  if (!CLOCK_TIME.test(draft.startTime)) errors.startTime = DELIVERIES_TEXT.deliveryStartTimeRequired;
  if (!CLOCK_TIME.test(draft.endTime)) errors.endTime = DELIVERIES_TEXT.deliveryEndTimeRequired;
  else if (!errors.startTime && draft.endTime <= draft.startTime) errors.endTime = DELIVERIES_TEXT.deliveryTimeOrder;
  return errors;
}

/** `fulfillmentMethod` + `delivery` of POST /requisitions. */
export function buildFulfillment(draft: FulfillmentDraft): Pick<CreateRequisitionRequest, "fulfillmentMethod" | "delivery"> {
  if (draft.method === "PICKUP") return { fulfillmentMethod: "PICKUP", delivery: null };
  return {
    fulfillmentMethod: "DELIVERY",
    delivery: {
      roomId: draft.room,
      schedule: draft.schedule,
      ...(draft.schedule === "ADVANCE" && { date: draft.date, startTime: draft.startTime, endTime: draft.endTime }),
      handoverMethod: draft.handoverMethod,
      note: draft.note.trim() || null,
    },
  };
}
