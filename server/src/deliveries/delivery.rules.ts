import type { DeliverySlot, HandoverMethod } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';

export type DeliveryDue = 'OVERDUE' | 'TODAY' | 'UPCOMING';

/** Queue grouping against today's Bangkok date (UC-10: "ถึงกำหนดวันนี้ / ล่วงหน้า"). */
export function deliveryDue(deliveryDate: string, today: string): DeliveryDue {
  if (deliveryDate < today) return 'OVERDUE';
  return deliveryDate === today ? 'TODAY' : 'UPCOMING';
}

const LEGACY_SLOT_ORDER: Record<DeliverySlot, string> = { MORNING: '00:00', AFTERNOON: '12:00', ANY: '24:00' };

type DeliverySchedule = {
  deliveryDate: string | null;
  deliverySlot: DeliverySlot | null;
  deliveryStartTime?: string | null;
  preparedAt: Date | null;
  id: number;
};

/** Queue order: wanted date, start time (or legacy slot), then preparation order. */
export function compareDeliveryJobs(a: DeliverySchedule, b: DeliverySchedule): number {
  const startA = a.deliveryStartTime ?? LEGACY_SLOT_ORDER[a.deliverySlot ?? 'ANY'];
  const startB = b.deliveryStartTime ?? LEGACY_SLOT_ORDER[b.deliverySlot ?? 'ANY'];
  return (
    (a.deliveryDate ?? '').localeCompare(b.deliveryDate ?? '') ||
    startA.localeCompare(startB) ||
    (a.preparedAt?.getTime() ?? 0) - (b.preparedAt?.getTime() ?? 0) ||
    a.id - b.id
  );
}

/** UC-10 "ถึงวันที่ต้องการรับของแล้วหรือไม่": starting before the wanted date is refused. */
export function assertDeliveryDateReached(deliveryDate: string, today: string): void {
  if (deliveryDate > today) {
    throw AppException.invalidTransition('ยังไม่ถึงวันที่ผู้เบิกต้องการรับของ จึงยังเริ่มจัดส่งไม่ได้');
  }
}

export const MAX_DELIVERY_PHOTOS = 1;

/**
 * "ข้อมูลการส่งมอบครบถ้วนหรือไม่" of "ยืนยันการจัดส่ง" (BR-D7): the courier hands over the way
 * the requester chose, so the photo count follows the requisition's handover method.
 * - DROP_OFF: exactly 1 evidence photo
 * - HAND_OVER: no photo
 */
export function validateDeliveryEvidence(input: {
  handoverMethod: HandoverMethod;
  photoCount: number;
}): void {
  if (input.handoverMethod === 'DROP_OFF') {
    if (input.photoCount === 0) throw AppException.field('photos', 'กรุณาแนบรูปหลักฐาน 1 รูป');
    if (input.photoCount > MAX_DELIVERY_PHOTOS) {
      throw AppException.field('photos', `แนบรูปหลักฐานได้ ${MAX_DELIVERY_PHOTOS} รูปเท่านั้น`);
    }
  } else if (input.photoCount > 0) {
    throw AppException.field('photos', 'ใบเบิกวัสดุที่ส่งถึงมือไม่ต้องแนบรูปหลักฐาน');
  }
}
