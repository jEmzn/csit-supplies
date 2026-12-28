import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/errors/app.exception';
import { Page } from '../common/http/pagination';
import { bangkokMonthRange, bangkokParts, toBangkokIso } from '../common/time/bangkok';
import { PrismaService, Tx } from '../prisma/prisma.service';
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
    fundSource: r.fundSource,
    isMonthlyOpening: r.isMonthlyOpening,
    receivedAt: toBangkokIso(r.receivedAt),
    note: r.note,
    recordedBy: r.recordedBy,
  };
}
export type StockReceiptDto = ReturnType<typeof toStockReceiptDto>;

export async function recordStockReceipt(tx: Tx, officerId: number, input: CreateStockReceiptInput) {
  const material = await tx.material.findUnique({
    where: { id: input.materialId, archivedAt: null },
    select: {
      id: true,
      openingStock: { select: { id: true } },
      stockReceipts: { select: { id: true }, take: 1 },
    },
  });
  if (!material) throw AppException.field('materialId', 'ไม่พบวัสดุนี้ในระบบ');

  const now = new Date();
  const receivedAt = resolveReceivedAt(input.receivedAt, now);
  const { year, month } = bangkokParts(now);
  const { start, end } = bangkokMonthRange(year, month);
  const inCurrentMonth = receivedAt >= start && receivedAt < end;
  const earlierReceipt = inCurrentMonth && input.fundSource ? await tx.stockReceipt.findFirst({
    where: { materialId: material.id, receivedAt: { gte: start, lt: end } },
    select: { id: true },
  }) : null;
  const receipt = await tx.stockReceipt.create({
    data: {
      materialId: material.id,
      quantity: input.quantity,
      fundSource: input.fundSource,
      isMonthlyOpening: Boolean(input.fundSource && inCurrentMonth && !earlierReceipt),
      receivedAt,
      note: input.note,
      recordedById: officerId,
    },
    include,
  });

  // Older clients without a fund retain the one-time initial stock entry.
  if (!input.fundSource && !material.openingStock && material.stockReceipts.length === 0) {
    await tx.openingStock.create({
      data: {
        materialId: material.id,
        quantity: receipt.quantity,
        recordedAt: receivedAt,
        recordedById: officerId,
        stockReceiptId: receipt.id,
      },
    });
  }
  return receipt;
}

@Injectable()
export class StockReceiptsService {
  constructor(private readonly prisma: PrismaService, private readonly stock: StockService) {}

  async create(user: AuthUser, input: CreateStockReceiptInput): Promise<StockReceiptDto> {
    const created = await this.stock.runExclusive(() =>
      this.prisma.$transaction((tx) => recordStockReceipt(tx, user.id, input)),
    );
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
