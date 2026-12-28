import { Injectable } from '@nestjs/common';
import type { Prisma, SupplyReview } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';
import { toBangkokIso } from '../common/time/bangkok';
import { NotificationMessages } from '../notifications/notification-messages';
import { NotificationsService } from '../notifications/notifications.service';
import { PointsService } from '../points/points.service';
import { PrismaService, Tx } from '../prisma/prisma.service';
import type { SaveSupplyReviewInput } from './supply-review.schemas';

/** `SupplyReview` schema of openapi.yaml. */
export function toSupplyReviewDto(r: SupplyReview) {
  return {
    materialId: r.materialId,
    rating: r.rating,
    comment: r.comment,
    createdAt: toBangkokIso(r.createdAt),
    updatedAt: toBangkokIso(r.updatedAt),
  };
}

/** Items the requester really got: issued more than 0, and the requisition reached them (BR-R4). */
const receivedItems = (requesterId: number) =>
  ({
    issuedQty: { gt: 0 },
    requisition: { requesterId, status: { in: ['RECEIVED', 'DELIVERED'] } },
  }) satisfies Prisma.RequisitionItemWhereInput;

@Injectable()
export class SupplyReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly points: PointsService,
  ) {}

  /** GET /supply-reviews/mine — at most one per material, so no pagination. */
  async listMine(reviewerId: number) {
    const rows = await this.prisma.supplyReview.findMany({
      where: { reviewerId },
      orderBy: { materialId: 'asc' },
    });
    return rows.map(toSupplyReviewDto);
  }

  /** PUT /supply-reviews/materials/{materialId}/mine — create, or edit the existing review (BR-R3). */
  async save(reviewerId: number, materialId: number, input: SaveSupplyReviewInput) {
    const material = await this.prisma.material.findUnique({
      where: { id: materialId },
      select: { id: true },
    });
    if (!material) throw AppException.notFound();
    const received = await this.prisma.requisitionItem.findFirst({
      where: { materialId, ...receivedItems(reviewerId) },
      select: { id: true },
    });
    if (!received) {
      throw AppException.invalidTransition('รีวิวได้เฉพาะวัสดุที่คุณได้รับแล้ว');
    }

    return this.prisma.$transaction(async (tx) => {
      let pointsEarned = 0;
      // write first: SQLite then holds the lock, so a double click cannot create two reviews
      const edited = await tx.supplyReview.updateMany({
        where: { reviewerId, materialId },
        data: input,
      });
      if (edited.count === 0) {
        // first review of this material by this requester: the only one that earns points (BR-P3)
        const created = await tx.supplyReview.create({ data: { reviewerId, materialId, ...input } });
        pointsEarned = await this.points.awardReviewInTx(tx, reviewerId, created.id);
      }
      const saved = await tx.supplyReview.findUniqueOrThrow({
        where: { reviewerId_materialId: { reviewerId, materialId } },
      });
      return { ...toSupplyReviewDto(saved), pointsEarned };
    });
  }

  /**
   * GET /supply-reviews/requisitions/{requisitionId} — what this requester thinks of the materials
   * they got here. A review belongs to the person and material, so it may come from an earlier
   * requisition; nothing before the materials are received.
   */
  async listForRequisition(requisitionId: number) {
    const r = await this.prisma.requisition.findUnique({
      where: { id: requisitionId },
      select: {
        requesterId: true,
        status: true,
        items: { where: { issuedQty: { gt: 0 } }, select: { materialId: true } },
      },
    });
    if (!r) throw AppException.notFound();
    if (r.status !== 'RECEIVED' && r.status !== 'DELIVERED') return [];
    const rows = await this.prisma.supplyReview.findMany({
      where: { reviewerId: r.requesterId, materialId: { in: r.items.map((i) => i.materialId) } },
      orderBy: { materialId: 'asc' },
    });
    return rows.map(toSupplyReviewDto);
  }

  /** GET /supply-reviews/summary — reviewed materials only. */
  async summary() {
    const rows = await this.prisma.supplyReview.groupBy({
      by: ['materialId'],
      _avg: { rating: true },
      _count: { _all: true },
      orderBy: { materialId: 'asc' },
    });
    return rows.map((r) => ({
      materialId: r.materialId,
      averageRating: Math.round(r._avg.rating! * 10) / 10,
      reviewCount: r._count._all,
    }));
  }

  /** GET /supply-reviews/materials/{materialId} — latest edit first, with the reviewer's name. */
  async listForMaterial(materialId: number, page: number, pageSize: number) {
    const material = await this.prisma.material.findUnique({
      where: { id: materialId },
      select: { id: true },
    });
    if (!material) throw AppException.notFound();
    const where = { materialId };
    const [rows, total] = await Promise.all([
      this.prisma.supplyReview.findMany({
        where,
        include: { reviewer: { select: { id: true, name: true } } },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.supplyReview.count({ where }),
    ]);
    return {
      items: rows.map((r) => ({ ...toSupplyReviewDto(r), reviewer: r.reviewer })),
      total,
      page,
      pageSize,
    };
  }

  /**
   * Remind the requester to review what they just got (BR-R5). Call once, in the transaction that
   * moves the requisition to RECEIVED or DELIVERED. A delivery also invites a courier review
   * (BR-C5); a pickup is silent when everything was reviewed before.
   */
  async remindInTx(tx: Tx, requisitionId: number): Promise<void> {
    const r = await tx.requisition.findUniqueOrThrow({
      where: { id: requisitionId },
      select: {
        number: true,
        requesterId: true,
        fulfillmentMethod: true,
        items: { where: { issuedQty: { gt: 0 } }, select: { materialId: true } },
      },
    });
    const materialIds = r.items.map((i) => i.materialId);
    const reviewed = await tx.supplyReview.count({
      where: { reviewerId: r.requesterId, materialId: { in: materialIds } },
    });
    const count = materialIds.length - reviewed;
    const delivered = r.fulfillmentMethod === 'DELIVERY';
    if (count <= 0 && !delivered) return;
    await this.notifications.notifyUser(tx, r.requesterId, {
      type: 'SUPPLY_REVIEW_REMINDER',
      refType: 'REQUISITION',
      refId: requisitionId,
      message: delivered
        ? NotificationMessages.deliveryReviewReminder(r.number, count)
        : NotificationMessages.supplyReviewReminder(r.number, count),
    });
  }
}
