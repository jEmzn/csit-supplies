import { Injectable } from '@nestjs/common';
import { Db, PrismaService } from '../prisma/prisma.service';
import { computeStockFigures, ISSUED_STATUSES, StockFigures } from './stock.calc';

/**
 * BE-05: the single place that computes `balance` / `available`.
 * Every endpoint (materials list, requisition create, ...) goes through here.
 */
@Injectable()
export class StockService {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Stock figures for the given materials (or all materials).
   * Pass a transaction client to read inside an ongoing transaction (BR-6).
   */
  async getStockSummary(
    materialIds?: number[],
    db: Db = this.prisma,
  ): Promise<Map<number, StockFigures>> {
    const ids =
      materialIds ??
      (await db.material.findMany({ select: { id: true }, orderBy: { id: 'asc' } })).map(
        (m) => m.id,
      );
    if (ids.length === 0) return new Map();
    const whereMaterial = { materialId: { in: ids } };

    const [openings, receipts, items] = await Promise.all([
      db.openingStock.findMany({
        where: whereMaterial,
        select: { materialId: true, quantity: true, fundSource: true },
      }),
      db.stockReceipt.groupBy({
        by: ['materialId', 'fundSource'],
        where: { ...whereMaterial, openingStock: null },
        _sum: { quantity: true },
      }),
      db.requisitionItem.findMany({
        where: {
          ...whereMaterial,
          requisition: { status: { in: ['PENDING', ...ISSUED_STATUSES] } },
        },
        select: {
          materialId: true,
          requestedQty: true,
          issuedQty: true,
          stateBudgetIssuedQty: true,
          requisition: { select: { status: true } },
        },
      }),
    ]);

    return computeStockFigures(
      ids,
      openings,
      receipts.map((r) => ({ materialId: r.materialId, quantity: r._sum.quantity ?? 0, fundSource: r.fundSource })),
      items.map((i) => ({
        materialId: i.materialId,
        requestedQty: i.requestedQty,
        issuedQty: i.issuedQty,
        stateBudgetIssuedQty: i.stateBudgetIssuedQty,
        status: i.requisition.status,
      })),
    );
  }

  async getOne(materialId: number, db: Db = this.prisma): Promise<StockFigures> {
    const map = await this.getStockSummary([materialId], db);
    return map.get(materialId)!;
  }

  /**
   * Run stock-reserving work one at a time inside this process.
   * SQLite transactions start DEFERRED, so two concurrent "read available then insert"
   * transactions could otherwise both pass the check; serialising them guarantees BR-6.
   */
  runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(() => fn());
    this.queue = run.catch(() => undefined);
    return run;
  }
}
