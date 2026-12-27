import type { Prisma } from '@prisma/client';
import { toBangkokIso, toBangkokIsoOrNull } from '../common/time/bangkok';
import { displayDeliveryLocation, displayLocation } from './requisition.rules';

const userRef = { select: { id: true, name: true } } as const;

export const requisitionInclude = {
  requester: userRef,
  room: { select: { id: true, name: true } },
  deliveryRoom: { select: { id: true, name: true } },
  courier: userRef,
  deliveryPhotos: { select: { id: true }, orderBy: { id: 'asc' } },
  acknowledgedBy: userRef,
  preparedBy: userRef,
  officerConfirmedBy: userRef,
  purchaseRequest: { select: { id: true } },
  items: { include: { material: true }, orderBy: { id: 'asc' } },
} satisfies Prisma.RequisitionInclude;

export const requisitionSummaryInclude = {
  requester: userRef,
  room: { select: { id: true, name: true } },
  _count: { select: { items: true } },
} satisfies Prisma.RequisitionInclude;

export type RequisitionWithRelations = Prisma.RequisitionGetPayload<{
  include: typeof requisitionInclude;
}>;
export type RequisitionWithSummary = Prisma.RequisitionGetPayload<{
  include: typeof requisitionSummaryInclude;
}>;

/** API path of a delivery evidence photo (served with auth; FE loads it as a blob). */
export const deliveryPhotoPath = (requisitionId: number, photoId: number) =>
  `/requisitions/${requisitionId}/delivery-photos/${photoId}`;

/** `DeliveryInfo` schema of openapi.yaml; null for PICKUP. */
export function toDeliveryInfo(r: RequisitionWithRelations) {
  if (r.fulfillmentMethod !== 'DELIVERY') return null;
  return {
    room: r.deliveryRoom,
    otherLocation: r.deliveryOtherLocation,
    location: displayDeliveryLocation(r),
    date: r.deliveryDate!,
    slot: r.deliverySlot!,
    handoverMethod: r.handoverMethod!,
    note: r.deliveryNote,
    courier: r.courier,
    assignedAt: toBangkokIsoOrNull(r.assignedAt),
    outForDeliveryAt: toBangkokIsoOrNull(r.outForDeliveryAt),
    deliveredAt: toBangkokIsoOrNull(r.deliveredAt),
    resultNote: r.deliveryResultNote,
    photos: r.deliveryPhotos.map((p) => ({ id: p.id, url: deliveryPhotoPath(r.id, p.id) })),
  };
}

/** `ReceiptInfo` schema of openapi.yaml; null for DELIVERY (the courier's confirmation is enough). */
export function toReceiptInfo(r: RequisitionWithRelations) {
  if (r.fulfillmentMethod !== 'PICKUP') return null;
  return {
    officerConfirmedAt: toBangkokIsoOrNull(r.officerConfirmedAt),
    officerConfirmedBy: r.officerConfirmedBy,
    requesterConfirmedAt: toBangkokIsoOrNull(r.requesterConfirmedAt),
    receivedAt: toBangkokIsoOrNull(r.receivedAt),
    pointsResult: r.pickupPointsResult,
  };
}

/** `Requisition` schema of openapi.yaml. */
export function toRequisitionDto(r: RequisitionWithRelations) {
  return {
    id: r.id,
    number: r.number,
    requester: r.requester,
    type: r.type,
    room: r.room,
    otherLocation: r.otherLocation,
    officialTask: r.officialTask,
    location: displayLocation(r),
    purpose: r.purpose,
    status: r.status,
    /** แหล่งเงิน: เจ้าหน้าที่เลือกตอนรับทราบ (null = ยังไม่รับทราบ หรือไม่ได้ระบุ) */
    fundSource: r.fundSource,
    requestedAt: toBangkokIso(r.requestedAt),
    acknowledgedAt: toBangkokIsoOrNull(r.acknowledgedAt),
    acknowledgedBy: r.acknowledgedBy,
    preparedAt: toBangkokIsoOrNull(r.preparedAt),
    preparedBy: r.preparedBy,
    cancelledAt: toBangkokIsoOrNull(r.cancelledAt),
    /** id of the purchase request whose DONE created this requisition, or null. */
    purchaseRequestId: r.purchaseRequest?.id ?? null,
    fulfillmentMethod: r.fulfillmentMethod,
    delivery: toDeliveryInfo(r),
    receipt: toReceiptInfo(r),
    items: r.items.map((i) => ({
      materialId: i.materialId,
      materialCode: i.material.code,
      materialName: i.material.name,
      model: i.material.model,
      unit: i.material.unit,
      requestedQty: i.requestedQty,
      issuedQty: i.issuedQty,
    })),
  };
}
export type RequisitionDto = ReturnType<typeof toRequisitionDto>;

/** `RequisitionSummary` schema of openapi.yaml. */
export function toRequisitionSummaryDto(r: RequisitionWithSummary) {
  return {
    id: r.id,
    number: r.number,
    requester: r.requester,
    type: r.type,
    location: displayLocation(r),
    status: r.status,
    requestedAt: toBangkokIso(r.requestedAt),
    acknowledgedAt: toBangkokIsoOrNull(r.acknowledgedAt),
    itemCount: r._count.items,
    fulfillmentMethod: r.fulfillmentMethod,
    deliveryDate: r.deliveryDate,
    officerConfirmedReceipt: r.officerConfirmedAt !== null,
    requesterConfirmedReceipt: r.requesterConfirmedAt !== null,
  };
}
export type RequisitionSummaryDto = ReturnType<typeof toRequisitionSummaryDto>;
