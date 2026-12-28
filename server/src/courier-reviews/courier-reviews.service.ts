import { Injectable } from '@nestjs/common';
import type { CourierReview } from '@prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/errors/app.exception';
import { toBangkokIso } from '../common/time/bangkok';
import { PointsService } from '../points/points.service';
import { PrismaService } from '../prisma/prisma.service';
import type { SaveSupplyReviewInput } from '../supply-reviews/supply-review.schemas';

/** `CourierReview` schema of openapi.yaml. */
function toCourierReviewDto(r: CourierReview) {
  return {
    rating: r.rating,
    comment: r.comment,
    createdAt: toBangkokIso(r.createdAt),
    updatedAt: toBangkokIso(r.updatedAt),
  };
}

const oneDecimal = (n: number) => Math.round(n * 10) / 10;
const newestFirst = [{ updatedAt: 'desc' as const }, { id: 'desc' as const }];

@Injectable()
export class CourierReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly points: PointsService,
  ) {}

  /** GET /requisitions/{id}/courier-review — `review` is null while nobody wrote one. */
  async get(user: AuthUser, requisitionId: number) {
    const r = await this.prisma.requisition.findUnique({
      where: { id: requisitionId },
      select: { requesterId: true, courierReview: true },
    });
    if (!r || (user.role !== 'OFFICER' && r.requesterId !== user.id)) throw AppException.notFound();
    return { review: r.courierReview && toCourierReviewDto(r.courierReview) };
  }

  /** PUT /requisitions/{id}/courier-review — create, or edit the existing review (BR-C1, BR-C2). */
  async save(requesterId: number, requisitionId: number, input: SaveSupplyReviewInput) {
    const r = await this.prisma.requisition.findUnique({
      where: { id: requisitionId },
      select: { requesterId: true, status: true, courierId: true },
    });
    if (!r || r.requesterId !== requesterId) throw AppException.notFound();
    if (r.status !== 'DELIVERED' || r.courierId === null) {
      throw AppException.invalidTransition('รีวิวผู้จัดส่งได้เมื่อจัดส่งวัสดุแล้วเท่านั้น');
    }

    return this.prisma.$transaction(async (tx) => {
      let pointsEarned = 0;
      // write first: SQLite then holds the lock, so a double click cannot create two reviews
      const edited = await tx.courierReview.updateMany({ where: { requisitionId }, data: input });
      if (edited.count === 0) {
        await tx.courierReview.create({ data: { requisitionId, ...input } });
        pointsEarned = await this.points.awardCourierReviewInTx(tx, requesterId, requisitionId);
      }
      const saved = await tx.courierReview.findUniqueOrThrow({ where: { requisitionId } });
      return { ...toCourierReviewDto(saved), isNew: edited.count === 0, pointsEarned };
    });
  }

  /**
   * GET /courier-reviews/received — the courier's own rating. Only stars and comments leave the
   * API: a name, requisition number or date would tell who wrote it (BR-C3).
   */
  async listReceived(courierId: number, page: number, pageSize: number) {
    const where = { requisition: { courierId } };
    const [rows, stats] = await Promise.all([
      this.prisma.courierReview.findMany({
        where,
        select: { rating: true, comment: true },
        orderBy: newestFirst,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.courierReview.aggregate({ where, _avg: { rating: true }, _count: { _all: true } }),
    ]);
    return {
      averageRating: stats._avg.rating === null ? null : oneDecimal(stats._avg.rating),
      items: rows,
      total: stats._count._all,
      page,
      pageSize,
    };
  }
}
