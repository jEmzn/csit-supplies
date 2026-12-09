import type { RequisitionType } from '@prisma/client';
import { AppException, FieldError } from '../common/errors/app.exception';

export interface LocationInput {
  type: RequisitionType;
  roomId?: number | null;
  otherLocation: string | null;
  officialTask: string | null;
}

export interface ResolvedLocation {
  roomId: number | null;
  otherLocation: string | null;
  officialTask: string | null;
}

/**
 * BR-3 (stage 2 of POST /requisitions):
 * - ROOM_ACTIVITY needs roomId OR otherLocation (roomId wins when both are sent)
 * - OFFICIAL needs officialTask
 * Fields unrelated to the chosen type are stored as null.
 */
export function resolveLocation(input: LocationInput): ResolvedLocation {
  if (input.type === 'ROOM_ACTIVITY') {
    if (input.roomId !== undefined && input.roomId !== null) {
      return { roomId: input.roomId, otherLocation: null, officialTask: null };
    }
    if (input.otherLocation)
      return { roomId: null, otherLocation: input.otherLocation, officialTask: null };
    throw AppException.field('otherLocation', 'กรุณาเลือกห้องหรือระบุสถานที่จัดกิจกรรม');
  }
  if (input.officialTask)
    return { roomId: null, otherLocation: null, officialTask: input.officialTask };
  throw AppException.field('officialTask', 'กรุณาระบุงานราชการที่จะใช้');
}

/** `location` display text: room name ?? otherLocation ?? officialTask. */
export function displayLocation(r: {
  room?: { name: string } | null;
  otherLocation: string | null;
  officialTask: string | null;
}): string {
  return r.room?.name ?? r.otherLocation ?? r.officialTask ?? '';
}

export interface RequisitionItemForAck {
  materialId: number;
  requestedQty: number;
  materialName: string;
}

/**
 * BR-11 (acknowledge): issuedQty must be given for every item of the requisition — no more, no less —
 * and 0 ≤ issuedQty ≤ requestedQty. Returns field errors (empty = OK).
 */
export function validateAcknowledgeItems(
  requisitionItems: RequisitionItemForAck[],
  submitted: { materialId: number; issuedQty: number }[],
): FieldError[] {
  const errors: FieldError[] = [];
  const byMaterial = new Map(requisitionItems.map((i) => [i.materialId, i]));
  const seen = new Set<number>();

  submitted.forEach((s, index) => {
    const item = byMaterial.get(s.materialId);
    if (seen.has(s.materialId)) {
      errors.push({ field: `items[${index}].materialId`, message: 'ระบุวัสดุนี้ซ้ำ' });
    } else if (!item) {
      errors.push({ field: `items[${index}].materialId`, message: 'วัสดุนี้ไม่อยู่ในใบเบิกวัสดุ' });
    } else if (s.issuedQty < 0 || s.issuedQty > item.requestedQty) {
      errors.push({
        field: `items[${index}].issuedQty`,
        message: `จำนวนที่จ่ายจริงต้องอยู่ระหว่าง 0 ถึง ${item.requestedQty}`,
      });
    }
    seen.add(s.materialId);
  });

  const missing = requisitionItems.filter((i) => !seen.has(i.materialId));
  if (missing.length > 0) {
    errors.push({
      field: 'items',
      message: `กรุณาระบุจำนวนที่จ่ายจริงให้ครบทุกรายการ (ขาด: ${missing.map((m) => m.materialName).join(', ')})`,
    });
  }
  return errors;
}
