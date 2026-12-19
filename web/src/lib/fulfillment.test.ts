import { describe, expect, it } from "vitest";
import { buildFulfillment, canDeliver, EMPTY_FULFILLMENT, validateFulfillment } from "./fulfillment";

const today = "2026-12-19";
const room = { type: "ROOM_ACTIVITY" as const };
const official = { type: "OFFICIAL" as const };
const delivery = { ...EMPTY_FULFILLMENT, method: "DELIVERY" as const, date: today };

describe("fulfillment draft (UC-03 delivery extension)", () => {
  it("PICKUP needs nothing and sends delivery = null", () => {
    expect(validateFulfillment(EMPTY_FULFILLMENT, official, today)).toEqual({});
    expect(buildFulfillment({ ...EMPTY_FULFILLMENT, date: today })).toEqual({ fulfillmentMethod: "PICKUP", delivery: null });
  });

  it("DELIVERY needs a date that is not in the past", () => {
    expect(validateFulfillment({ ...delivery, date: "" }, room, today)).toEqual({ date: "กรุณาระบุวันที่ต้องการรับของ" });
    expect(validateFulfillment({ ...delivery, date: "2026-12-18" }, room, today)).toEqual({ date: "วันที่ต้องการรับของต้องไม่เป็นวันในอดีต" });
    expect(validateFulfillment(delivery, room, today)).toEqual({});
  });

  it("only requisitions with a usage place can be delivered (OFFICIAL cannot)", () => {
    expect(canDeliver(room)).toBe(true);
    expect(canDeliver({ type: null })).toBe(true);
    expect(canDeliver(official)).toBe(false);
    expect(validateFulfillment(delivery, official, today)).toHaveProperty("method");
  });

  it("builds the request body without a place (the server uses the usage place); empty note -> null", () => {
    expect(buildFulfillment({ ...delivery, note: " " })).toEqual({
      fulfillmentMethod: "DELIVERY",
      delivery: { date: today, slot: "ANY", handoverPreference: "HAND_ONLY", note: null },
    });
  });
});
