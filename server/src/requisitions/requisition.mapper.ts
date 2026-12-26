import type { Prisma } from '@prisma/client';
import { toBangkokIso, toBangkokIsoOrNull } from '../common/time/bangkok';
import { displayLocation } from './requisition.rules';

const userRef = { select: { id: true, name: true } } as const;

export const requisitionInclude = {
  requester: userRef,
  room: { select: { id: true, name: true } },
  acknowledgedBy: userRef,
  preparedBy: userRef,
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
  };
}
export type RequisitionSummaryDto = ReturnType<typeof toRequisitionSummaryDto>;
