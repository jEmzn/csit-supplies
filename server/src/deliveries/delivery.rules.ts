import type { DeliverySlot, HandoverPreference, HandoverResult } from '@prisma/client';
import { AppException, FieldError } from '../common/errors/app.exception';

export type DeliveryDue = 'OVERDUE' | 'TODAY' | 'UPCOMING';

/** Queue grouping against today's Bangkok date (UC-10: "ถึงกำหนดวันนี้ / ล่วงหน้า"). */
export function deliveryDue(deliveryDate: string, today: string): DeliveryDue {
  if (deliveryDate < today) return 'OVERDUE';
  return deliveryDate === today ? 'TODAY' : 'UPCOMING';
}

const SLOT_ORDER: Record<DeliverySlot, number> = { MORNING: 0, AFTERNOON: 1, ANY: 2 };

/** Queue / my-jobs order: wanted date → slot (morning, afternoon, any) → prepared first. */
export function compareDeliveryJobs(
  a: {
    deliveryDate: string | null;
    deliverySlot: DeliverySlot | null;
    preparedAt: Date | null;
    id: number;
  },
  b: {
    deliveryDate: string | null;
    deliverySlot: DeliverySlot | null;
    preparedAt: Date | null;
    id: number;
  },
): number {
  return (
    (a.deliveryDate ?? '').localeCompare(b.deliveryDate ?? '') ||
    SLOT_ORDER[a.deliverySlot ?? 'ANY'] - SLOT_ORDER[b.deliverySlot ?? 'ANY'] ||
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

export const MAX_DELIVERY_PHOTOS = 3;

/**
 * Evidence rules of "ยืนยันการจัดส่ง":
 * - LEFT_AT_SPOT: allowed only if the requester chose LEAVE_ALLOWED (409), needs 1–3 photos and a drop spot
 * - HANDED: photos optional (0–3)
 */
export function validateDeliveryEvidence(input: {
  handoverResult: HandoverResult;
  handoverPreference: HandoverPreference | null;
  dropSpot: string | null;
  photoCount: number;
}): void {
  if (input.handoverResult === 'LEFT_AT_SPOT' && input.handoverPreference !== 'LEAVE_ALLOWED') {
    throw AppException.invalidTransition(
      'ผู้เบิกไม่ได้อนุญาตให้วางวัสดุไว้ ณ จุดที่ระบุ กรุณาส่งถึงมือหรือติดต่อผู้เบิกเพื่อนัดส่งใหม่',
    );
  }
  const errors: FieldError[] = [];
  if (input.photoCount > MAX_DELIVERY_PHOTOS) {
    errors.push({ field: 'photos', message: `แนบรูปได้ไม่เกิน ${MAX_DELIVERY_PHOTOS} รูป` });
  }
  if (input.handoverResult === 'LEFT_AT_SPOT') {
    if (input.photoCount === 0) {
      errors.push({ field: 'photos', message: 'กรุณาถ่ายรูปวัสดุที่วางไว้อย่างน้อย 1 รูป' });
    }
    if (!input.dropSpot) errors.push({ field: 'dropSpot', message: 'กรุณาระบุจุดที่วางวัสดุ' });
  }
  if (errors.length > 0) throw AppException.validation(errors);
}
