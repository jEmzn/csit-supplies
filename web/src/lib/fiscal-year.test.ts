import { describe, expect, it } from "vitest";
import { calendarYearOf, currentFiscalYear, fiscalYearLabel, formatBaht } from "./fiscal-year";

describe("fiscal year helpers", () => {
  it("October starts the next fiscal year (Bangkok time)", () => {
    expect(currentFiscalYear(new Date("2026-09-30T16:59:00Z"))).toBe(2026);
    expect(currentFiscalYear(new Date("2026-09-30T17:00:00Z"))).toBe(2027);
    expect(fiscalYearLabel(2027)).toBe("ปีงบประมาณ 2570");
    expect(calendarYearOf(2027, 11)).toBe(2026);
    expect(calendarYearOf(2027, 3)).toBe(2027);
  });
  it("formats baht with satang", () => {
    expect(formatBaht(4593)).toBe("4,593.00 บาท");
  });
});
