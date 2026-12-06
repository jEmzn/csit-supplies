import { AppException } from '../common/errors/app.exception';
import { bangkokDateString, parseClientDateTime } from '../common/time/bangkok';

/** Small allowance for client clocks running slightly ahead of the server. */
export const CLOCK_SKEW_MS = 60_000;

/**
 * BR-14: resolve `receivedAt`.
 * - null/absent           -> now
 * - "YYYY-MM-DD" of today -> now (the date picker only sends a date)
 * - any other value       -> parsed (no offset = Bangkok time)
 * - in the future         -> 400 VALIDATION_ERROR
 */
export function resolveReceivedAt(value: string | null | undefined, now: Date = new Date()): Date {
  if (value === undefined || value === null || value.trim() === '') return now;
  const parsed = parseClientDateTime(value.trim());
  if (!parsed) throw AppException.field('receivedAt', 'รูปแบบวันที่รับเข้าไม่ถูกต้อง');
  if (parsed.dateOnly && value.trim() === bangkokDateString(now)) return now;
  const diff = parsed.date.getTime() - now.getTime();
  if (diff > CLOCK_SKEW_MS) throw AppException.field('receivedAt', 'วันที่รับเข้าต้องไม่เป็นวันในอนาคต');
  return diff > 0 ? now : parsed.date;
}
