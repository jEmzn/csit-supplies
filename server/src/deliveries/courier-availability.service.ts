import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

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

  async set(courierId: number, available: boolean): Promise<{ available: boolean }> {
    await this.prisma.user.update({
      where: { id: courierId },
      data: { courierAvailable: available },
    });
    return { available };
  }

  /** Counts only: requesters do not need to know which courier is away. */
  async summary(): Promise<{ availableCount: number; totalCount: number }> {
    const [availableCount, totalCount] = await Promise.all([
      this.prisma.user.count({ where: { role: 'COURIER', courierAvailable: true } }),
      this.prisma.user.count({ where: { role: 'COURIER' } }),
    ]);
    return { availableCount, totalCount };
  }
}
