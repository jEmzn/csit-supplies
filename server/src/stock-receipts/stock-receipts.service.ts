import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/errors/app.exception';
import { Page } from '../common/http/pagination';
import { toBangkokIso } from '../common/time/bangkok';
import { PrismaService } from '../prisma/prisma.service';
import { StockService } from '../stock/stock.service';
import { resolveReceivedAt } from './received-at';
import type { CreateStockReceiptInput, ListStockReceiptsQuery } from './stock-receipt.schemas';

const include = {
  material: { select: { code: true, name: true, unit: true } },
  recordedBy: { select: { id: true, name: true } },
} satisfies Prisma.StockReceiptInclude;
type StockReceiptRow = Prisma.StockReceiptGetPayload<{ include: typeof include }>;

/** `StockReceipt` schema of openapi.yaml. */
export function toStockReceiptDto(r: StockReceiptRow) {
  return {
    id: r.id,
    materialId: r.materialId,
    materialCode: r.material.code,
    materialName: r.material.name,
    unit: r.material.unit,
    quantity: r.quantity,
    receivedAt: toBangkokIso(r.receivedAt),
    note: r.note,
    recordedBy: r.recordedBy,
  };
}
export type StockReceiptDto = ReturnType<typeof toStockReceiptDto>;

@Injectable()
export class StockReceiptsService {
  constructor(private readonly prisma: PrismaService, private readonly stock: StockService) {}

  /** Balance/available rise immediately because they are computed from receipts. */
  async create(user: AuthUser, input: CreateStockReceiptInput): Promise<StockReceiptDto> {
    const created = await this.stock.runExclusive(() => this.prisma.$transaction(async (tx) => {
      const material = await tx.material.findUnique({ where: { id: input.materialId, archivedAt: null }, select: { id: true } });
      if (!material) throw AppException.field('materialId', 'ไม่พบวัสดุนี้ในระบบ');
      return tx.stockReceipt.create({
        data: {
          materialId: material.id,
          quantity: input.quantity,
          receivedAt: resolveReceivedAt(input.receivedAt),
          note: input.note,
          recordedById: user.id,
        },
        include,
      });
    }));
    return toStockReceiptDto(created);
  }

  /** Newest receivedAt first. */
  async list(query: ListStockReceiptsQuery): Promise<Page<StockReceiptDto>> {
    const where = query.materialId !== undefined ? { materialId: query.materialId } : {};
    const [rows, total] = await Promise.all([
      this.prisma.stockReceipt.findMany({
        where,
        include,
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.stockReceipt.count({ where }),
    ]);
    return {
      items: rows.map(toStockReceiptDto),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
}
