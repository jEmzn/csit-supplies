import { COMMON_TEXT } from "@/constants/common";
import { DATE_TEXT, THAI_MONTHS_FULL, THAI_MONTHS_SHORT } from "@/constants/date";
/**
 * Date helpers. The API always sends Gregorian ISO strings; the UI shows Buddhist-era dates
 * such as `6 ธ.ค. 2569` in Thailand time (Asia/Bangkok, UTC+7, no DST).
 */
export { THAI_MONTHS_FULL, THAI_MONTHS_SHORT };

const BKK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface BangkokParts {
  year: number; // Gregorian
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
}

export function bangkokParts(input: string | Date): BangkokParts | null {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;
  const shifted = new Date(date.getTime() + BKK_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

export const toBuddhistYear = (gregorianYear: number) => gregorianYear + 543;

function parseDateOnly(s: string): { year: number; month: number; day: number } | null {
  const m = DATE_ONLY.exec(s);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/** `2026-12-06` or `2026-12-06T09:30:00+07:00` -> `6 ธ.ค. 2569`. */
export function formatThaiDate(input: string | Date | null | undefined): string {
  if (!input) return COMMON_TEXT.unavailable;
  const parts = typeof input === "string" && DATE_ONLY.test(input) ? parseDateOnly(input) : bangkokParts(input);
  if (!parts) return COMMON_TEXT.unavailable;
  return DATE_TEXT.date(parts.day, THAI_MONTHS_SHORT[parts.month - 1], toBuddhistYear(parts.year));
}

/** `6 ธ.ค. 2569 09:30 น.` */
export function formatThaiDateTime(input: string | Date | null | undefined): string {
  if (!input) return COMMON_TEXT.unavailable;
  const p = bangkokParts(input);
  if (!p) return COMMON_TEXT.unavailable;
  const hh = String(p.hour).padStart(2, "0");
  const mm = String(p.minute).padStart(2, "0");
  return DATE_TEXT.dateTime(p.day, THAI_MONTHS_SHORT[p.month - 1], toBuddhistYear(p.year), hh, mm);
}

/** `ธันวาคม 2569` */
export function formatThaiMonthYear(year: number, month: number): string {
  return DATE_TEXT.monthYear(THAI_MONTHS_FULL[month - 1], toBuddhistYear(year));
}

/** Relative time in Thai: "เมื่อสักครู่", "5 นาทีที่แล้ว", "3 ชั่วโมงที่แล้ว", "2 วันที่แล้ว", else a date. */
export function formatRelativeThai(input: string | Date, now: Date = new Date()): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return COMMON_TEXT.unavailable;
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 60) return DATE_TEXT.justNow;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return DATE_TEXT.minutesAgo(min);
  const hr = Math.floor(min / 60);
  if (hr < 24) return DATE_TEXT.hoursAgo(hr);
  const day = Math.floor(hr / 24);
  if (day < 7) return DATE_TEXT.daysAgo(day);
  return formatThaiDate(date);
}

/** Today in Thailand as `YYYY-MM-DD`. */
export function todayBangkok(now: Date = new Date()): string {
  const p = bangkokParts(now)!;
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function tomorrowBangkok(now: Date = new Date()): string {
  return todayBangkok(new Date(now.getTime() + 24 * 60 * 60 * 1000));
}

/** Current year/month in Thailand. */
export function currentBangkokYearMonth(now: Date = new Date()): { year: number; month: number } {
  const p = bangkokParts(now)!;
  return { year: p.year, month: p.month };
}

/** Shift (year, month) by delta months. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const idx = year * 12 + (month - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

/** `2026-12` for the `month` filter of GET /requisitions. */
export function toYearMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** `YYYY-MM-DD` is before `today` (Bangkok). Used for BR "no past neededDate". */
export function isPastDate(dateOnly: string, today: string = todayBangkok()): boolean {
  return dateOnly < today;
}
