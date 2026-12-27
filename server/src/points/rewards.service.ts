import { Injectable } from '@nestjs/common';
import type { Prisma, Reward } from '@prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/errors/app.exception';
import { toBangkokIso, toBangkokIsoOrNull } from '../common/time/bangkok';
import { NotificationMessages } from '../notifications/notification-messages';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService, Tx } from '../prisma/prisma.service';
import type { CreateRewardInput, ListRedemptionsQuery, UpdateRewardInput } from './points.schemas';
import { PointsService } from './points.service';

/** `Reward` schema of openapi.yaml. */
export function toRewardDto(r: Reward) {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    pointCost: r.pointCost,
    stock: r.stock,
    isActive: r.isActive,
  };
}

const userRef = { select: { id: true, name: true } } as const;
const redemptionInclude = {
  user: userRef,
  handedOverBy: userRef,
  cancelledBy: userRef,
} satisfies Prisma.RewardRedemptionInclude;
type RedemptionRow = Prisma.RewardRedemptionGetPayload<{ include: typeof redemptionInclude }>;

/** `Redemption` schema of openapi.yaml. */
function toRedemptionDto(r: RedemptionRow) {
  return {
    id: r.id,
    requester: r.user,
    rewardId: r.rewardId,
    rewardName: r.rewardName,
    pointsSpent: r.pointsSpent,
    status: r.status,
    createdAt: toBangkokIso(r.createdAt),
    handedOverAt: toBangkokIsoOrNull(r.handedOverAt),
    handedOverBy: r.handedOverBy,
    cancelledAt: toBangkokIsoOrNull(r.cancelledAt),
    cancelledBy: r.cancelledBy,
  };
}

const ALREADY_DONE = {
  HANDED_OVER: 'รายการแลกนี้มอบของขวัญไปแล้ว',
  CANCELLED: 'รายการแลกนี้ถูกยกเลิกไปแล้ว',
} as const;

/**
 * ของขวัญและการแลก. Every change starts with a conditional write, so SQLite serialises
 * simultaneous clicks and the later one sees what the earlier one did.
 */
@Injectable()
export class RewardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly points: PointsService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------------------------------------------------------------- rewards (BR-P5)

  /** Officers see every reward; requesters only the open ones (sold out included). */
  async list(user: AuthUser) {
    const rows = await this.prisma.reward.findMany({
      where: user.role === 'OFFICER' ? {} : { isActive: true },
      orderBy: [{ isActive: 'desc' }, { pointCost: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toRewardDto);
  }

  async create(input: CreateRewardInput) {
    return toRewardDto(await this.prisma.reward.create({ data: input }));
  }

  /** `previous` guards against overwriting a redemption or another officer's edit made meanwhile. */
  async update(id: number, { previous, ...data }: UpdateRewardInput) {
    const res = await this.prisma.reward.updateMany({ where: { id, ...previous }, data });
    const current = await this.prisma.reward.findUnique({ where: { id } });
    if (!current) throw AppException.notFound();
    if (res.count === 0) {
      throw AppException.invalidTransition(
        current.stock !== previous.stock
          ? `จำนวนของขวัญเปลี่ยนเป็น ${current.stock} ชิ้นแล้ว กรุณาตรวจสอบแล้วลองอีกครั้ง`
          : 'ข้อมูลของขวัญนี้ถูกแก้ไขไปแล้ว กรุณาตรวจสอบแล้วลองอีกครั้ง',
      );
    }
    return toRewardDto(current);
  }

  // ---------------------------------------------------------------- redemptions (BR-P6, BR-P7)

  /** POST /rewards/{id}/redeem — one piece: reserve it, charge the points, tell the officers. */
  async redeem(user: AuthUser, rewardId: number, acceptedCost: number) {
    const id = await this.prisma.$transaction(async (tx) => {
      const reserved = await tx.reward.updateMany({
        where: { id: rewardId, isActive: true, stock: { gt: 0 }, pointCost: acceptedCost },
        data: { stock: { decrement: 1 } },
      });
      const reward = await tx.reward.findUnique({ where: { id: rewardId } });
      if (!reward) throw AppException.notFound();
      if (reserved.count === 0) {
        throw AppException.invalidTransition(
          !reward.isActive
            ? 'ของขวัญนี้ปิดให้แลกแล้ว'
            : reward.stock <= 0
              ? 'ของขวัญนี้หมดแล้ว'
              : `ของขวัญนี้เปลี่ยนเป็นใช้ ${reward.pointCost} แต้มแล้ว กรุณาตรวจสอบแล้วแลกอีกครั้ง`,
        );
      }
      const balance = await this.points.balance(tx, user.id);
      if (balance < reward.pointCost) {
        // rolls the reservation back
        throw AppException.invalidTransition(
          `แต้มไม่พอ ต้องใช้ ${reward.pointCost} แต้ม คุณมี ${balance} แต้ม`,
        );
      }
      const redemption = await tx.rewardRedemption.create({
        data: {
          userId: user.id,
          rewardId,
          rewardName: reward.name,
          pointsSpent: reward.pointCost,
        },
      });
      await tx.pointTransaction.create({
        data: {
          userId: user.id,
          type: 'REDEMPTION',
          amount: -reward.pointCost,
          redemptionId: redemption.id,
        },
      });
      await this.notifications.notifyOfficers(tx, {
        type: 'NEW_REDEMPTION',
        refType: 'REDEMPTION',
        refId: redemption.id,
        message: NotificationMessages.newRedemption(user.name, reward.name),
      });
      return redemption.id;
    });
    return this.getDto(id);
  }

  /** GET /redemptions/mine */
  listMine(userId: number, page: number, pageSize: number) {
    return this.page({ userId }, 'desc', page, pageSize);
  }

  /** GET /redemptions (officer) — waiting ones oldest first, otherwise newest first. */
  listAll({ status, page, pageSize }: ListRedemptionsQuery) {
    return this.page(
      status ? { status } : {},
      status === 'PENDING' ? 'asc' : 'desc',
      page,
      pageSize,
    );
  }

  /** POST /redemptions/{id}/hand-over (officer) */
  async handOver(officer: AuthUser, id: number) {
    await this.prisma.$transaction(async (tx) => {
      const r = await this.closePending(
        tx,
        { id },
        {
          status: 'HANDED_OVER',
          handedOverAt: new Date(),
          handedOverById: officer.id,
        },
      );
      await this.notifications.notifyUser(tx, r.userId, {
        type: 'REDEMPTION_HANDED_OVER',
        refType: 'REDEMPTION',
        refId: id,
        message: NotificationMessages.redemptionHandedOver(r.rewardName),
      });
    });
    return this.getDto(id);
  }

  /** POST /redemptions/{id}/cancel — officer: any, requester: own only. Returns points and piece. */
  async cancel(user: AuthUser, id: number) {
    const byOfficer = user.role === 'OFFICER';
    await this.prisma.$transaction(async (tx) => {
      const r = await this.closePending(tx, byOfficer ? { id } : { id, userId: user.id }, {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelledById: user.id,
      });
      await tx.reward.update({ where: { id: r.rewardId }, data: { stock: { increment: 1 } } });
      await tx.pointTransaction.create({
        data: {
          userId: r.userId,
          type: 'REDEMPTION_REFUND',
          amount: r.pointsSpent,
          redemptionId: id,
        },
      });
      if (byOfficer) {
        await this.notifications.notifyUser(tx, r.userId, {
          type: 'REDEMPTION_CANCELLED',
          refType: 'REDEMPTION',
          refId: id,
          message: NotificationMessages.redemptionCancelled(r.rewardName, r.pointsSpent),
        });
      }
    });
    return this.getDto(id);
  }

  /** Conditional PENDING -> `data.status`: of two simultaneous clicks only one gets through. */
  private async closePending(
    tx: Tx,
    where: { id: number; userId?: number },
    data: Prisma.RewardRedemptionUncheckedUpdateManyInput,
  ) {
    const res = await tx.rewardRedemption.updateMany({
      where: { ...where, status: 'PENDING' },
      data,
    });
    const current = await tx.rewardRedemption.findFirst({ where });
    if (!current) throw AppException.notFound();
    if (res.count === 0) {
      throw AppException.invalidTransition(
        ALREADY_DONE[current.status as keyof typeof ALREADY_DONE],
      );
    }
    return current;
  }

  private async getDto(id: number) {
    return toRedemptionDto(
      await this.prisma.rewardRedemption.findUniqueOrThrow({
        where: { id },
        include: redemptionInclude,
      }),
    );
  }

  private async page(
    where: Prisma.RewardRedemptionWhereInput,
    order: Prisma.SortOrder,
    page: number,
    pageSize: number,
  ) {
    const [rows, total] = await Promise.all([
      this.prisma.rewardRedemption.findMany({
        where,
        include: redemptionInclude,
        orderBy: [{ createdAt: order }, { id: order }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.rewardRedemption.count({ where }),
    ]);
    return { items: rows.map(toRedemptionDto), total, page, pageSize };
  }
}
