import { Controller, Get } from '@nestjs/common';
import { compareNames } from '../common/collation';
import { normalDeliveryMinutes } from '../config/delivery.config';
import { PrismaService } from '../prisma/prisma.service';

@Controller()
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /categories — all roles. */
  @Get('categories')
  async categories() {
    return this.prisma.category.findMany({
      select: { id: true, name: true },
      orderBy: { id: 'asc' },
    });
  }

  /** GET /rooms — all roles, sorted by name. */
  @Get('rooms')
  async rooms() {
    const rooms = await this.prisma.room.findMany({ select: { id: true, name: true } });
    return rooms
      .sort((a, b) => compareNames(a.name, b.name))
      .map((room) => ({ ...room, normalDeliveryMinutes: normalDeliveryMinutes(room.name) }));
  }
}
