import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const COURIER_ONLINE_MS = 90_000;

export function onlineCouriersWhere(now = Date.now()): Prisma.UserWhereInput {
  return {
    role: 'COURIER',
    courierLastSeenAt: { gte: new Date(now - COURIER_ONLINE_MS) },
  };
}

/** Whether couriers take new delivery jobs (BR-D10), stored on User.courierAvailable. */
@Injectable()
export class CourierAvailabilityService {
  constructor(private readonly prisma: PrismaService) {}

  async isAvailable(courierId: number): Promise<boolean> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: courierId },
      select: { courierAvailable: true },
    });
    return user.courierAvailable;
  }

  async heartbeat(courierId: number): Promise<void> {
    await this.prisma.user.update({
      where: { id: courierId },
      data: { courierLastSeenAt: new Date() },
    });
  }

  async set(courierId: number, available: boolean): Promise<{ available: boolean }> {
    await this.prisma.user.update({
      where: { id: courierId },
      data: { courierAvailable: available, courierLastSeenAt: new Date() },
    });
    return { available };
  }

  /** Counts only: requesters do not need to know which courier is away. */
  async summary(): Promise<{ availableCount: number; onlineCount: number; totalCount: number }> {
    const [availableCount, onlineCount, totalCount] = await Promise.all([
      this.prisma.user.count({ where: { role: 'COURIER', courierAvailable: true } }),
      this.prisma.user.count({ where: onlineCouriersWhere() }),
      this.prisma.user.count({ where: { role: 'COURIER' } }),
    ]);
    return { availableCount, onlineCount, totalCount };
  }
}
