import { Injectable } from '@nestjs/common';
import { bangkokDateString, bangkokMonthRange, bangkokParts, toBangkokIso } from '../common/time/bangkok';
import { NotificationMessages } from '../notifications/notification-messages';
import { NotificationsService } from '../notifications/notifications.service';
import { Db, PrismaService, Tx } from '../prisma/prisma.service';
import {
  COURIER_REVIEW_MONTHLY_CAP,
  COURIER_REVIEW_POINTS,
  PICKUP_DAILY_CAP,
  PICKUP_MONTHLY_CAP,
  PICKUP_POINTS,
  pickupPointsResult,
  REVIEW_POINTS,
} from './points.rules';

/** แต้มสะสม: a ledger of PointTransaction rows. The balance is computed, never stored (BR-P8). */
@Injectable()
export class PointsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async balance(db: Db, userId: number): Promise<number> {
    const sum = await db.pointTransaction.aggregate({ where: { userId }, _sum: { amount: true } });
    return sum._sum.amount ?? 0;
  }

  /** GET /points/me */
  async summary(userId: number) {
    const now = new Date();
    const today = bangkokDateString(now);
    const [balance, paid, courierReviews] = await Promise.all([
      this.balance(this.prisma, userId),
      this.paidPickupDays(this.prisma, userId, today),
      this.paidCourierReviews(this.prisma, userId, now),
    ]);
    return {
      balance,
      pickup: {
        points: PICKUP_POINTS,
        dailyCap: PICKUP_DAILY_CAP,
        monthlyCap: PICKUP_MONTHLY_CAP,
        earnedToday: paid.filter((d) => d === today).length,
        earnedThisMonth: paid.length,
      },
      reviewPoints: REVIEW_POINTS,
      courierReview: {
        points: COURIER_REVIEW_POINTS,
        monthlyCap: COURIER_REVIEW_MONTHLY_CAP,
        earnedThisMonth: courierReviews,
      },
    };
  }

  /** GET /points/me/transactions — newest first. */
  async transactions(userId: number, page: number, pageSize: number) {
    const where = { userId };
    const [rows, total] = await Promise.all([
      this.prisma.pointTransaction.findMany({
        where,
        include: {
          requisition: { select: { id: true, number: true } },
          supplyReview: { select: { material: { select: { name: true } } } },
          redemption: { select: { rewardName: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.pointTransaction.count({ where }),
    ]);
    return {
      items: rows.map((t) => ({
        id: t.id,
        type: t.type,
        amount: t.amount,
        requisition: t.requisition,
        materialName: t.supplyReview?.material.name ?? null,
        rewardName: t.redemption?.rewardName ?? null,
        createdAt: toBangkokIso(t.createdAt),
      })),
      total,
      page,
      pageSize,
    };
  }

  /**
   * BR-P1: points for a pickup. Call once, in the transaction that moves the requisition to
   * RECEIVED (it already holds SQLite's write lock, so the caps are counted on settled rows).
   * No points is not an error: the reason is kept on the requisition and told to the requester.
   */
  async awardPickupInTx(tx: Tx, requisitionId: number, receivedAt: Date): Promise<void> {
    const r = await tx.requisition.findUniqueOrThrow({
      where: { id: requisitionId },
      select: {
        number: true,
        requesterId: true,
        pointsEligible: true,
        _count: { select: { items: { where: { issuedQty: { gt: 0 } } } } },
      },
    });
    const day = bangkokDateString(receivedAt);
    const result = pickupPointsResult(
      r.pointsEligible,
      r._count.items > 0,
      day,
      await this.paidPickupDays(tx, r.requesterId, day),
    );
    if (result === 'AWARDED') {
      await tx.pointTransaction.create({
        data: {
          userId: r.requesterId,
          type: 'PICKUP',
          amount: PICKUP_POINTS,
          pickupDay: day,
          requisitionId,
          createdAt: receivedAt,
        },
      });
    }
    await tx.requisition.update({
      where: { id: requisitionId },
      data: { pickupPointsResult: result },
    });
    await this.notifications.notifyUser(tx, r.requesterId, {
      type: 'PICKUP_POINTS',
      refType: 'REQUISITION',
      refId: requisitionId,
      message: NotificationMessages.pickupPoints(r.number, result, PICKUP_POINTS),
    });
  }

  /** BR-P3: points for the first review of a material. Call where the review is created. */
  async awardReviewInTx(tx: Tx, userId: number, supplyReviewId: number): Promise<number> {
    await tx.pointTransaction.create({
      data: { userId, type: 'SUPPLY_REVIEW', amount: REVIEW_POINTS, supplyReviewId },
    });
    return REVIEW_POINTS;
  }

  /**
   * BR-C4: points for the first courier review of a delivery, or 0 when this month's cap is used up.
   * Call where the review is created: the transaction then holds SQLite's write lock.
   */
  async awardCourierReviewInTx(tx: Tx, userId: number, requisitionId: number): Promise<number> {
    const now = new Date();
    if ((await this.paidCourierReviews(tx, userId, now)) >= COURIER_REVIEW_MONTHLY_CAP) return 0;
    await tx.pointTransaction.create({
      data: {
        userId,
        type: 'COURIER_REVIEW',
        amount: COURIER_REVIEW_POINTS,
        requisitionId,
        createdAt: now,
      },
    });
    return COURIER_REVIEW_POINTS;
  }

  /** Paid courier reviews in the Bangkok calendar month of `at`. */
  private paidCourierReviews(db: Db, userId: number, at: Date): Promise<number> {
    const { year, month } = bangkokParts(at);
    const { start, end } = bangkokMonthRange(year, month);
    return db.pointTransaction.count({
      where: { userId, type: 'COURIER_REVIEW', createdAt: { gte: start, lt: end } },
    });
  }

  /** Days with a paid pickup in the calendar month of `day`. */
  private async paidPickupDays(db: Db, userId: number, day: string): Promise<string[]> {
    const rows = await db.pointTransaction.findMany({
      where: { userId, type: 'PICKUP', pickupDay: { startsWith: day.slice(0, 7) } },
      select: { pickupDay: true },
    });
    return rows.map((r) => r.pickupDay!);
  }
}
