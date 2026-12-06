import { bangkokYearMonth } from '../common/time/bangkok';

/** BR-7: "REQ-YYYYMM-" for the Bangkok month of the request date. */
export function requisitionPrefix(requestedAt: Date): string {
  return `REQ-${bangkokYearMonth(requestedAt)}-`;
}

/**
 * BR-7: next number REQ-YYYYMM-NNNN. The 4-digit sequence restarts at 0001 every month.
 * `lastNumberOfMonth` is the highest existing number with the same prefix (or null).
 */
export function nextRequisitionNumber(requestedAt: Date, lastNumberOfMonth: string | null): string {
  const prefix = requisitionPrefix(requestedAt);
  let seq = 1;
  if (lastNumberOfMonth && lastNumberOfMonth.startsWith(prefix)) {
    const parsed = Number(lastNumberOfMonth.slice(prefix.length));
    if (Number.isInteger(parsed) && parsed > 0) seq = parsed + 1;
  }
  return `${prefix}${String(seq).padStart(4, '0')}`;
}
