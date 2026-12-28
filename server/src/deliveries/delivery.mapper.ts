import type { Prisma } from '@prisma/client';
import { toBangkokIsoOrNull } from '../common/time/bangkok';
import { deliveryEstimate, displayDeliveryLocation } from '../requisitions/requisition.rules';
import { deliveryDue } from './delivery.rules';

export const deliveryJobInclude = {
  requester: { select: { id: true, name: true } },
  deliveryRoom: { select: { id: true, name: true } },
  courier: { select: { id: true, name: true } },
  _count: { select: { items: true } },
} satisfies Prisma.RequisitionInclude;

export type DeliveryJobRow = Prisma.RequisitionGetPayload<{ include: typeof deliveryJobInclude }>;

/** `DeliveryJob` schema of openapi.yaml. `today` = Bangkok date; null hides `due` (history). */
export function toDeliveryJobDto(r: DeliveryJobRow, today: string | null) {
  return {
    id: r.id,
    number: r.number,
    requester: r.requester,
    status: r.status,
    itemCount: r._count.items,
    location: displayDeliveryLocation(r),
    date: r.deliveryDate,
    slot: r.deliverySlot!,
    startTime: r.deliveryStartTime,
    endTime: r.deliveryEndTime,
    ...deliveryEstimate(r),
    handoverMethod: r.handoverMethod!,
    note: r.deliveryNote,
    courier: r.courier,
    preparedAt: toBangkokIsoOrNull(r.preparedAt),
    deliveredAt: toBangkokIsoOrNull(r.deliveredAt),
    due: today && r.deliveryDate ? deliveryDue(r.deliveryDate, today) : null,
  };
}
export type DeliveryJobDto = ReturnType<typeof toDeliveryJobDto>;
