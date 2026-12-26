import { createTestContext, expectError, TestContext } from './helpers';

describe('GET /dashboard (department head overview) (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestContext();
  });
  afterAll(() => ctx.close());

  it.each(['requester1', 'officer'] as const)(
    'is for the department head only (%s gets 403)',
    async (who) => {
      const res = await ctx.as(who).get('/dashboard').expect(403);
      expectError(res.body, 'FORBIDDEN');
    },
  );

  it('the head can read the monthly report but cannot change stock', async () => {
    await ctx.as('head').get('/reports/monthly?year=2026&month=11').expect(200);
    const res = await ctx
      .as('head')
      .post('/stock-receipts', { materialId: 1, quantity: 1 })
      .expect(403);
    expectError(res.body, 'FORBIDDEN');
  });

  it('summarises the seeded work queue and low stock (default reorder point 5)', async () => {
    const { body } = await ctx.as('head').get('/dashboard').expect(200);
    expect(body.counts).toEqual({
      pendingRequisitions: 1,
      preparingRequisitions: 0,
      openPurchaseRequests: 1,
      lowStockMaterials: 4,
      outOfStockMaterials: 1,
    });
    expect(body.lowStock.map((m: { code: string }) => m.code)).toEqual([
      'PP-001',
      'IT-003',
      'IT-004',
      'PP-002',
    ]);
    expect(body.pendingRequisitions).toHaveLength(1);
    expect(body.pendingRequisitions[0]).toMatchObject({ itemCount: expect.any(Number) });
    expect(body.monthlyTrend).toHaveLength(6);
  });

  it('follows each material reorder point set by the officer', async () => {
    await ctx
      .as('officer')
      .patch('/materials/2', {
        code: 'ST-002',
        name: 'ปากกาไวท์บอร์ด สีแดง',
        categoryId: 1,
        unit: 'ด้าม',
        model: null,
        reorderPoint: 20,
      })
      .expect(200);
    const material = (await ctx.as('officer').get('/materials?q=ST-002').expect(200)).body.items[0];
    expect(material).toMatchObject({ reorderPoint: 20, lowStock: true });
    const { body } = await ctx.as('head').get('/dashboard').expect(200);
    expect(body.counts.lowStockMaterials).toBe(5);
  });

  it('rejects a negative reorder point', async () => {
    const res = await ctx.as('officer').patch('/materials/2', {
      code: 'ST-002',
      name: 'ปากกาไวท์บอร์ด สีแดง',
      categoryId: 1,
      unit: 'ด้าม',
      model: null,
      reorderPoint: -1,
    });
    expect(res.status).toBe(400);
  });
});
