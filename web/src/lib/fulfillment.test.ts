import { describe, expect, it } from "vitest";
import { buildFulfillment, EMPTY_FULFILLMENT, formatDeliveryEta, resolveDeliveryRoom, validateFulfillment } from "./fulfillment";

const today = "2026-12-19";
const tomorrow = "2026-12-20";
const delivery = { ...EMPTY_FULFILLMENT, method: "DELIVERY" as const, schedule: "ADVANCE" as const, room: 1, date: tomorrow, startTime: "09:30", endTime: "11:15" };

describe("fulfillment draft (UC-03 delivery extension)", () => {
  it("PICKUP needs nothing and sends delivery = null", () => {
    expect(validateFulfillment(EMPTY_FULFILLMENT, today)).toEqual({});
    expect(buildFulfillment({ ...EMPTY_FULFILLMENT, date: today })).toEqual({ fulfillmentMethod: "PICKUP", delivery: null });
  });

  it("DELIVERY needs a place, a date from tomorrow onward, and an ordered time range", () => {
    expect(validateFulfillment({ ...delivery, room: null, date: "" }, today)).toEqual({
      room: "กรุณาเลือกห้องจัดส่ง",
      date: "กรุณาระบุวันที่ต้องการรับของ",
    });
    for (const date of ["2026-12-18", today]) {
      expect(validateFulfillment({ ...delivery, date }, today)).toEqual({ date: "เบิกล่วงหน้าได้ตั้งแต่วันถัดไป" });
    }
    expect(validateFulfillment({ ...delivery, startTime: "", endTime: "" }, today)).toEqual({
      startTime: "กรุณาระบุเวลาเริ่มต้น",
      endTime: "กรุณาระบุเวลาสิ้นสุด",
    });
    expect(validateFulfillment({ ...delivery, endTime: "08:00" }, today)).toEqual({ endTime: "เวลาสิ้นสุดต้องหลังเวลาเริ่มต้น" });
    expect(validateFulfillment(delivery, today)).toEqual({});
  });

  it("defaults to the current usage room and never reuses a typed location", () => {
    const header = { type: "ROOM_ACTIVITY" as const, room: 1, otherLocation: "" };
    expect(resolveDeliveryRoom(null, header)).toBe(1);
    expect(resolveDeliveryRoom(null, { ...header, room: 3 })).toBe(3);
    expect(resolveDeliveryRoom(2, header)).toBe(2);
    expect(resolveDeliveryRoom(null, { ...header, room: "OTHER" })).toBeNull();
    expect(resolveDeliveryRoom(null, { ...header, type: "OFFICIAL" })).toBeNull();
  });

  it("builds the advance request body and omits stale schedule values when switching to normal", () => {
    expect(buildFulfillment({ ...delivery, note: " " })).toEqual({
      fulfillmentMethod: "DELIVERY",
      delivery: { roomId: 1, schedule: "ADVANCE", date: tomorrow, startTime: "09:30", endTime: "11:15", handoverMethod: "HAND_OVER", note: null },
    });
    const normal = { ...delivery, schedule: "NORMAL" as const, date: "2000-01-01" };
    expect(validateFulfillment(normal, today)).toEqual({});
    expect(buildFulfillment(normal)).toEqual({
      fulfillmentMethod: "DELIVERY",
      delivery: { roomId: 1, schedule: "NORMAL", handoverMethod: "HAND_OVER", note: null },
    });
  });
});

describe("normal delivery estimate", () => {
  it("shows duration and the arrival time in Bangkok", () => {
    const now = new Date("2026-12-27T14:45:00+07:00");
    const arrival = new Date("2026-12-27T15:00:00+07:00");
    expect(formatDeliveryEta(15, arrival, now)).toBe("ประมาณ 15 นาที · คาดว่าจะถึง 15:00 น.");
  });

  it("includes the arrival date when delivery crosses midnight", () => {
    const now = new Date("2026-12-27T23:50:00+07:00");
    const arrival = new Date("2026-12-28T00:05:00+07:00");
    expect(formatDeliveryEta(15, arrival, now)).toBe("ประมาณ 15 นาที · คาดว่าจะถึง 28 ธ.ค. 2569 00:05 น.");
  });
});
