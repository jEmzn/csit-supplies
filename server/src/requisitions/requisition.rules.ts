import type { DeliverySlot, HandoverPreference, RequisitionType } from '@prisma/client';
import { AppException, FieldError } from '../common/errors/app.exception';

export interface LocationInput {
  type: RequisitionType;
  roomId?: number | null;
  otherLocation: string | null;
}

export interface ResolvedLocation {
  roomId: number | null;
  otherLocation: string | null;
  officialTask: string | null;
}

/**
 * BR-3 (stage 2 of POST /requisitions):
 * - ROOM_ACTIVITY needs roomId OR otherLocation (roomId wins when both are sent)
 * - OFFICIAL needs no location (the official task is no longer asked for)
 * Fields unrelated to the chosen type are stored as null.
 */
export function resolveLocation(input: LocationInput): ResolvedLocation {
  if (input.type === 'ROOM_ACTIVITY') {
    if (input.roomId !== undefined && input.roomId !== null) {
      return { roomId: input.roomId, otherLocation: null, officialTask: null };
    }
    if (input.otherLocation)
      return { roomId: null, otherLocation: input.otherLocation, officialTask: null };
    throw AppException.field('otherLocation', 'กรุณาเลือกสถานที่หรือระบุสถานที่จัดกิจกรรม');
  }
  return { roomId: null, otherLocation: null, officialTask: null };
}

export interface DeliveryInput {
  date: string;
  slot: DeliverySlot;
  handoverPreference: HandoverPreference;
  note: string | null;
}

/** Requisition columns written for the chosen fulfillment method. */
export interface ResolvedDelivery {
  fulfillmentMethod: 'PICKUP' | 'DELIVERY';
  deliveryDate: string | null;
  deliverySlot: DeliverySlot | null;
  handoverPreference: HandoverPreference | null;
  deliveryNote: string | null;
}

export const PICKUP_DELIVERY: ResolvedDelivery = {
  fulfillmentMethod: 'PICKUP',
  deliveryDate: null,
  deliverySlot: null,
  handoverPreference: null,
  deliveryNote: null,
};

/**
 * UC-03 delivery extension:
 * - PICKUP: every delivery column is null (delivery details sent anyway are ignored)
 * - DELIVERY: delivered to the usage place of the requisition, so only ROOM_ACTIVITY
 *   (which always has a room or a typed place) can be delivered; OFFICIAL has no place -> 400
 */
export function resolveDelivery(
  method: 'PICKUP' | 'DELIVERY',
  input: DeliveryInput | null | undefined,
  type: RequisitionType,
): ResolvedDelivery {
  if (method === 'PICKUP') return PICKUP_DELIVERY;
  if (type !== 'ROOM_ACTIVITY') {
    throw AppException.field(
      'fulfillmentMethod',
      'ใบเบิกเพื่อใช้ในงานราชการไม่มีสถานที่ใช้งาน จึงเลือกให้จัดส่งไม่ได้ กรุณาเลือกมารับเอง',
    );
  }
  if (!input) throw AppException.field('delivery', 'กรุณาระบุข้อมูลการจัดส่ง');
  return {
    fulfillmentMethod: 'DELIVERY',
    deliveryDate: input.date,
    deliverySlot: input.slot,
    handoverPreference: input.handoverPreference,
    deliveryNote: input.note,
  };
}

/** `location` display text: room name ?? otherLocation; empty for OFFICIAL (no location). */
export function displayLocation(r: {
  room?: { name: string } | null;
  otherLocation: string | null;
}): string {
  return r.room?.name ?? r.otherLocation ?? '';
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
