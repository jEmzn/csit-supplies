import { describe, expect, it } from "vitest";
import { buildFulfillment, EMPTY_FULFILLMENT, validateFulfillment, withDeliveryDefaults } from "./fulfillment";

const today = "2026-12-19";
const delivery = { ...EMPTY_FULFILLMENT, method: "DELIVERY" as const, room: 1, date: today };

describe("fulfillment draft (UC-03 delivery extension)", () => {
  it("PICKUP needs nothing and sends delivery = null", () => {
    expect(validateFulfillment(EMPTY_FULFILLMENT, today)).toEqual({});
    expect(buildFulfillment({ ...EMPTY_FULFILLMENT, date: today })).toEqual({ fulfillmentMethod: "PICKUP", delivery: null });
  });

  it("DELIVERY needs a place and a date that is not in the past", () => {
    expect(validateFulfillment({ ...delivery, room: null, date: "" }, today)).toEqual({
      room: "กรุณาเลือกห้องหรือระบุสถานที่จัดส่ง",
      date: "กรุณาระบุวันที่ต้องการรับของ",
    });
    expect(validateFulfillment({ ...delivery, room: "OTHER", otherLocation: "  " }, today)).toHaveProperty("otherLocation");
    expect(validateFulfillment({ ...delivery, date: "2026-12-18" }, today)).toEqual({ date: "วันที่ต้องการรับของต้องไม่เป็นวันในอดีต" });
    expect(validateFulfillment(delivery, today)).toEqual({});
  });

  it("defaults the delivery place to the usage place, but keeps a place already chosen", () => {
    const header = { type: "ROOM_ACTIVITY" as const, room: "OTHER" as const, otherLocation: "ลานกิจกรรม" };
    expect(withDeliveryDefaults(EMPTY_FULFILLMENT, header)).toMatchObject({ method: "DELIVERY", room: "OTHER", otherLocation: "ลานกิจกรรม" });
    expect(withDeliveryDefaults({ ...EMPTY_FULFILLMENT, room: 2 }, header)).toMatchObject({ room: 2 });
    expect(withDeliveryDefaults(EMPTY_FULFILLMENT, { type: "OFFICIAL", room: null, otherLocation: "" })).toMatchObject({ room: null });
  });

  it("builds the request body (typed place trimmed, empty note -> null)", () => {
    expect(buildFulfillment({ ...delivery, room: "OTHER", otherLocation: " ห้องพัก ", note: " " })).toEqual({
      fulfillmentMethod: "DELIVERY",
      delivery: { roomId: null, otherLocation: "ห้องพัก", date: today, slot: "ANY", handoverPreference: "HAND_ONLY", note: null },
    });
  });
});
