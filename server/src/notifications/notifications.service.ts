import { Injectable } from '@nestjs/common';
import type { Notification, NotificationRefType, NotificationType } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';
import { toBangkokIso } from '../common/time/bangkok';
import { Db, PrismaService } from '../prisma/prisma.service';

export interface NotificationDto {
  id: number;
  type: NotificationType;
  message: string;
  refType: NotificationRefType;
  refId: number;
  isRead: boolean;
  createdAt: string;
}

interface NewNotification {
  type: NotificationType;
  refType: NotificationRefType;
  refId: number;
  message: string;
}

const LIST_LIMIT = 20;

export function toNotificationDto(n: Notification): NotificationDto {
  return {
    id: n.id,
    type: n.type,
    message: n.message,
    refType: n.refType,
    refId: n.refId,
    isRead: n.isRead,
    createdAt: toBangkokIso(n.createdAt),
  };
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** "Notify every officer" = one row per user with role OFFICER. */
  async notifyOfficers(db: Db, data: NewNotification): Promise<void> {
    const officers = await db.user.findMany({ where: { role: 'OFFICER' }, select: { id: true } });
    if (officers.length === 0) return;
    await db.notification.createMany({ data: officers.map((o) => ({ ...data, userId: o.id })) });
  }

  /** "Notify every courier" (new delivery job in the queue). */
  async notifyCouriers(db: Db, data: NewNotification): Promise<void> {
    const couriers = await db.user.findMany({ where: { role: 'COURIER' }, select: { id: true } });
    if (couriers.length === 0) return;
    await db.notification.createMany({ data: couriers.map((c) => ({ ...data, userId: c.id })) });
  }

  async notifyUser(db: Db, userId: number, data: NewNotification): Promise<void> {
    await db.notification.create({ data: { ...data, userId } });
  }

  /** Latest 20 (newest first) + total unread count. BR-9: own notifications only. */
  async list(userId: number, unreadOnly: boolean) {
    const [items, counts] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId, ...(unreadOnly ? { isRead: false } : {}) },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: LIST_LIMIT,
      }),
      this.prisma.notification.groupBy({
        by: ['refType'],
        where: { userId, isRead: false },
        _count: { _all: true },
      }),
    ]);
    const unreadByRefType = { REQUISITION: 0, PURCHASE_REQUEST: 0, REDEMPTION: 0 };
    for (const count of counts) unreadByRefType[count.refType] = count._count._all;
    return {
      items: items.map(toNotificationDto),
      unreadCount: Object.values(unreadByRefType).reduce((sum, n) => sum + n, 0),
      unreadByRefType,
    };
  }

  /** Someone else's notification -> 404. Idempotent. */
  async markRead(userId: number, id: number): Promise<void> {
    const result = await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
    if (result.count === 0) throw AppException.notFound();
  }
}
