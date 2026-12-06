import { describe, expect, it } from "vitest";
import {
  bangkokParts,
  currentBangkokYearMonth,
  formatRelativeThai,
  formatThaiDate,
  formatThaiDateTime,
  formatThaiMonthYear,
  isPastDate,
  shiftMonth,
  toYearMonthKey,
  todayBangkok,
} from "./date";

describe("Buddhist-era date formatting", () => {
  it("formats an ISO datetime as `6 ธ.ค. 2569`", () => {
    expect(formatThaiDate("2026-12-06T09:30:00+07:00")).toBe("6 ธ.ค. 2569");
  });

  it("formats a date-only string without timezone drift", () => {
    expect(formatThaiDate("2026-12-20")).toBe("20 ธ.ค. 2569");
    expect(formatThaiDate("2027-01-05")).toBe("5 ม.ค. 2570");
  });

  it("uses Thailand time: late evening UTC is already the next day in Bangkok", () => {
    expect(formatThaiDate("2026-12-05T20:00:00Z")).toBe("6 ธ.ค. 2569");
    expect(formatThaiDate("2026-12-31T17:30:00Z")).toBe("1 ม.ค. 2570");
  });

  it("formats date and time", () => {
    expect(formatThaiDateTime("2026-12-06T09:05:00+07:00")).toBe("6 ธ.ค. 2569 09:05 น.");
  });

  it("returns a dash for empty / invalid input", () => {
    expect(formatThaiDate(null)).toBe("-");
    expect(formatThaiDate("not-a-date")).toBe("-");
    expect(formatThaiDateTime(undefined)).toBe("-");
  });

  it("formats month + year with the full Thai month name", () => {
    expect(formatThaiMonthYear(2026, 12)).toBe("ธันวาคม 2569");
    expect(formatThaiMonthYear(2026, 1)).toBe("มกราคม 2569");
  });

  it("covers all twelve short month names", () => {
    const names = Array.from({ length: 12 }, (_, i) => formatThaiDate(`2026-${String(i + 1).padStart(2, "0")}-01`).split(" ")[1]);
    expect(names).toEqual(["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]);
  });
});

describe("relative time", () => {
  const now = new Date("2026-12-06T10:00:00+07:00");
  it("renders minutes / hours / days in Thai", () => {
    expect(formatRelativeThai("2026-12-06T09:59:40+07:00", now)).toBe("เมื่อสักครู่");
    expect(formatRelativeThai("2026-12-06T09:55:00+07:00", now)).toBe("5 นาทีที่แล้ว");
    expect(formatRelativeThai("2026-12-06T07:00:00+07:00", now)).toBe("3 ชั่วโมงที่แล้ว");
    expect(formatRelativeThai("2026-12-04T10:00:00+07:00", now)).toBe("2 วันที่แล้ว");
  });
  it("falls back to a Buddhist-era date after a week", () => {
    expect(formatRelativeThai("2026-11-14T10:00:00+07:00", now)).toBe("14 พ.ย. 2569");
  });
});

describe("Bangkok helpers", () => {
  it("todayBangkok / currentBangkokYearMonth", () => {
    const d = new Date("2026-12-31T18:00:00Z"); // 1 Jan 2027 01:00 in Bangkok
    expect(todayBangkok(d)).toBe("2027-01-01");
    expect(currentBangkokYearMonth(d)).toEqual({ year: 2027, month: 1 });
    expect(bangkokParts(d)?.hour).toBe(1);
  });

  it("shiftMonth wraps over years", () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 6, 0)).toEqual({ year: 2026, month: 6 });
  });

  it("toYearMonthKey pads the month", () => {
    expect(toYearMonthKey(2026, 3)).toBe("2026-03");
  });

  it("isPastDate compares day granularity", () => {
    expect(isPastDate("2026-12-05", "2026-12-06")).toBe(true);
    expect(isPastDate("2026-12-06", "2026-12-06")).toBe(false);
    expect(isPastDate("2026-12-07", "2026-12-06")).toBe(false);
  });
});
