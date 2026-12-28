import type { DeliverySlot, HandoverMethod, Requisition, RequisitionType } from '@prisma/client';
import { AppException, FieldError } from '../common/errors/app.exception';
import { toBangkokIso } from '../common/time/bangkok';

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
  schedule?: 'NORMAL' | 'ADVANCE';
  roomId?: number | null;
  otherLocation: string | null;
  date?: string;
  slot?: DeliverySlot;
  startTime?: string;
  endTime?: string;
  handoverMethod: HandoverMethod;
  note: string | null;
}

/** Requisition columns written for the chosen fulfillment method. */
export interface ResolvedDelivery {
  fulfillmentMethod: 'PICKUP' | 'DELIVERY';
  deliveryRoomId: number | null;
  deliveryOtherLocation: string | null;
  deliveryDate: string | null;
  deliverySlot: DeliverySlot | null;
  deliveryStartTime: string | null;
  deliveryEndTime: string | null;
  deliveryDurationMinutes: number | null;
  handoverMethod: HandoverMethod | null;
  deliveryNote: string | null;
}

export const PICKUP_DELIVERY: ResolvedDelivery = {
  fulfillmentMethod: 'PICKUP',
  deliveryRoomId: null,
  deliveryOtherLocation: null,
  deliveryDate: null,
  deliverySlot: null,
  deliveryStartTime: null,
  deliveryEndTime: null,
  deliveryDurationMinutes: null,
  handoverMethod: null,
  deliveryNote: null,
};

/**
 * UC-03 delivery extension:
 * - PICKUP: every delivery column is null (delivery details sent anyway are ignored)
 * - DELIVERY: needs a delivery place = roomId OR otherLocation (roomId wins when both are sent)
 */
export function resolveDelivery(
  method: 'PICKUP' | 'DELIVERY',
  input: DeliveryInput | null | undefined,
  durationMinutes: number | null = null,
): ResolvedDelivery {
  if (method === 'PICKUP') return PICKUP_DELIVERY;
  if (!input) throw AppException.field('delivery', 'กรุณาระบุข้อมูลการจัดส่ง');
  const hasRoom = input.roomId !== undefined && input.roomId !== null;
  if (!hasRoom && input.schedule) {
    throw AppException.field('delivery.roomId', 'กรุณาเลือกห้องจัดส่ง');
  }
  if (!hasRoom && !input.otherLocation) {
    throw AppException.field('delivery.otherLocation', 'กรุณาเลือกห้องหรือระบุสถานที่จัดส่ง');
  }
  const normal = input.schedule === 'NORMAL';
  const slot = input.schedule === 'ADVANCE' && input.startTime
    ? (input.startTime < '12:00' ? 'MORNING' : 'AFTERNOON')
    : input.slot ?? 'ANY';
  return {
    fulfillmentMethod: 'DELIVERY',
    deliveryRoomId: hasRoom ? input.roomId! : null,
    deliveryOtherLocation: hasRoom ? null : input.otherLocation,
    deliveryDate: normal ? null : input.date ?? null,
    deliverySlot: normal ? 'ANY' : slot,
    deliveryStartTime: normal ? null : input.startTime ?? null,
    deliveryEndTime: normal ? null : input.endTime ?? null,
    deliveryDurationMinutes: normal ? durationMinutes : null,
    handoverMethod: input.handoverMethod,
    deliveryNote: input.note,
  };
}

export function deliveryEstimate(r: { deliveryDurationMinutes: number | null; requestedAt: Date }) {
  const durationMinutes = r.deliveryDurationMinutes;
  return {
    durationMinutes,
    estimatedArrivalAt: durationMinutes === null
      ? null
      : toBangkokIso(new Date(r.requestedAt.getTime() + durationMinutes * 60_000)),
  };
}

const DISPATCH_BUFFER_MS = 3 * 60_000;
const ARRIVAL_EXTENSION_MS = 5 * 60_000;

/** Adjust the original ETA in fixed steps, keeping any extensions already applied at dispatch. */
export function revisedDeliveryArrival(
  estimatedArrivalAt: string | null,
  delivery: Pick<Requisition, 'status' | 'outForDeliveryAt'>,
  now = new Date(),
): string | null {
  if (!estimatedArrivalAt || delivery.status === 'DELIVERED' || delivery.status === 'CANCELLED') {
    return null;
  }
  const arrival = Date.parse(estimatedArrivalAt);
  const dispatchCutoff = delivery.status === 'OUT_FOR_DELIVERY' ? delivery.outForDeliveryAt : now;
  const elapsed = now.getTime() - arrival;
  const delay = dispatchCutoff
    ? Math.max(elapsed, dispatchCutoff.getTime() + DISPATCH_BUFFER_MS - arrival)
    : elapsed;
  if (delay < 0) return null;

  const steps = Math.floor(delay / ARRIVAL_EXTENSION_MS) + 1;
  return toBangkokIso(new Date(arrival + steps * ARRIVAL_EXTENSION_MS));
}

/** `location` display text: room name ?? otherLocation; empty for OFFICIAL (no location). */
export function displayLocation(r: {
  room?: { name: string } | null;
  otherLocation: string | null;
}): string {
  return r.room?.name ?? r.otherLocation ?? '';
}

/** Delivery place display text: room name ?? typed place. */
export function displayDeliveryLocation(r: {
  deliveryRoom?: { name: string } | null;
  deliveryOtherLocation: string | null;
}): string {
  return r.deliveryRoom?.name ?? r.deliveryOtherLocation ?? '';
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
