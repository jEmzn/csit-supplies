import type { PickupPointsResult } from '@prisma/client';

/** BR-P1: a confirmed pickup, at most once a day and 4 times a month (Bangkok calendar). */
export const PICKUP_POINTS = 10;
export const PICKUP_DAILY_CAP = 1;
export const PICKUP_MONTHLY_CAP = 4;
/** BR-P3: the first review of each material, whatever the stars. */
export const REVIEW_POINTS = 5;
/** BR-C4: the first save of a courier review, at most 4 a month (Bangkok calendar). */
export const COURIER_REVIEW_POINTS = 5;
export const COURIER_REVIEW_MONTHLY_CAP = 4;

/** `paidDays` = the user's earlier paid pickups ("YYYY-MM-DD"), any order. */
export function pickupPointsResult(
  eligible: boolean,
  gotSomething: boolean,
  day: string,
  paidDays: string[],
): PickupPointsResult {
  if (!eligible) return 'BEFORE_START';
  if (!gotSomething) return 'NOTHING_ISSUED';
  if (paidDays.filter((d) => d === day).length >= PICKUP_DAILY_CAP) return 'DAILY_CAP';
  const month = day.slice(0, 7);
  if (paidDays.filter((d) => d.startsWith(month)).length >= PICKUP_MONTHLY_CAP)
    return 'MONTHLY_CAP';
  return 'AWARDED';
}
