import { PrismaService } from '../prisma/prisma.service';
import { StockService } from './stock.service';

/** StockService wiring: maps DB rows into computeStockFigures (seed figures of ST-001 / PP-001). */
describe('StockService', () => {
  const fakePrisma = {
    material: { findMany: jest.fn().mockResolvedValue([{ id: 1 }, { id: 3 }]) },
    openingStock: {
      findMany: jest.fn().mockResolvedValue([
        { materialId: 1, quantity: 40 },
        { materialId: 3, quantity: 20 },
      ]),
    },
    stockReceipt: {
      groupBy: jest.fn().mockResolvedValue([{ materialId: 3, _sum: { quantity: 10 } }]),
    },
    requisitionItem: {
      findMany: jest.fn().mockResolvedValue([
        { materialId: 1, requestedQty: 4, issuedQty: 4, requisition: { status: 'PREPARED' } },
        { materialId: 3, requestedQty: 12, issuedQty: 12, requisition: { status: 'PREPARED' } },
        { materialId: 1, requestedQty: 6, issuedQty: 6, requisition: { status: 'PREPARED' } },
        { materialId: 3, requestedQty: 18, issuedQty: 18, requisition: { status: 'PREPARED' } },
        { materialId: 1, requestedQty: 2, issuedQty: null, requisition: { status: 'PENDING' } },
      ]),
    },
  };
  const service = new StockService(fakePrisma as unknown as PrismaService);

  it('BE-05: ST-001 = 30/28 and PP-001 = 0/0 after seed', async () => {
    const map = await service.getStockSummary();
    expect(map.get(1)).toMatchObject({ balance: 30, available: 28, reserved: 2 });
    expect(map.get(3)).toMatchObject({ balance: 0, available: 0 });
  });

  it('getOne returns a single material', async () => {
    expect(await service.getOne(1)).toMatchObject({ materialId: 1, balance: 30 });
  });

  it('returns an empty map for an empty id list', async () => {
    expect((await service.getStockSummary([])).size).toBe(0);
  });

  it('runExclusive serialises work, even when a task fails', async () => {
    const order: string[] = [];
    const slow = service.runExclusive(async () => {
      await new Promise((r) => setTimeout(r, 20));
      order.push('first');
      throw new Error('boom');
    });
    const fast = service.runExclusive(async () => {
      order.push('second');
      return 42;
    });
    await expect(slow).rejects.toThrow('boom');
    await expect(fast).resolves.toBe(42);
    expect(order).toEqual(['first', 'second']);
  });
});
