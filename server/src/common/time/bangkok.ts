/**
 * Timezone helpers. Business dates (month boundaries, "today", "not in the future")
 * are evaluated in Asia/Bangkok, which is a fixed UTC+07:00 offset (no DST).
 * All datetimes leave the API as ISO-8601 with an explicit "+07:00" offset.
 */
export const BANGKOK_OFFSET_MINUTES = 7 * 60;
const OFFSET_MS = BANGKOK_OFFSET_MINUTES * 60 * 1000;

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** Calendar parts of a Date as seen on a wall clock in Bangkok. */
export function bangkokParts(date: Date) {
  const shifted = new Date(date.getTime() + OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}

/** e.g. 2026-12-06T09:30:00+07:00 */
export function toBangkokIso(date: Date): string {
  const p = bangkokParts(date);
  return (
    `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}` +
    '+07:00'
  );
}

export function toBangkokIsoOrNull(date: Date | null | undefined): string | null {
  return date ? toBangkokIso(date) : null;
}

/** Build an instant from Bangkok wall-clock values. */
export function bangkokDate(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date {
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second) - OFFSET_MS);
}

/** [start, end) of a calendar month in Bangkok time. */
export function bangkokMonthRange(year: number, month: number): { start: Date; end: Date } {
  const start = bangkokDate(year, month, 1);
  const end = month === 12 ? bangkokDate(year + 1, 1, 1) : bangkokDate(year, month + 1, 1);
  return { start, end };
}

/** "YYYY-MM-DD" of the given instant in Bangkok. */
export function bangkokDateString(date: Date): string {
  const p = bangkokParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** "YYYYMM" of the given instant in Bangkok (used by requisition numbers). */
export function bangkokYearMonth(date: Date): string {
  const p = bangkokParts(date);
  return `${p.year}${pad(p.month)}`;
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True when "YYYY-MM-DD" is a real calendar date. */
export function isValidDateOnly(value: string): boolean {
  const m = DATE_ONLY.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

const LOCAL_DATETIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;
const OFFSET_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Parse a datetime sent by a client.
 * - ISO-8601 with "Z" or an offset: taken as-is.
 * - Without offset ("2026-12-06T10:00" or "2026-12-06"): interpreted as Bangkok wall-clock time.
 * Returns null when the value cannot be parsed.
 */
export function parseClientDateTime(value: string): { date: Date; dateOnly: boolean } | null {
  if (DATE_ONLY.test(value)) {
    if (!isValidDateOnly(value)) return null;
    const [y, m, d] = value.split('-').map(Number);
    return { date: bangkokDate(y, m, d), dateOnly: true };
  }
  const local = LOCAL_DATETIME.exec(value);
  if (local) {
    const [y, mo, d, h, mi, s] = local.slice(1).map((v) => Number(v ?? 0));
    if (!isValidDateOnly(`${local[1]}-${local[2]}-${local[3]}`) || h > 23 || mi > 59 || s > 59) {
      return null;
    }
    return { date: bangkokDate(y, mo, d, h, mi, s), dateOnly: false };
  }
  if (OFFSET_DATETIME.test(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : { date, dateOnly: false };
  }
  return null;
}
