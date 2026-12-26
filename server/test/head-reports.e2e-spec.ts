import { createTestContext, expectError, TestContext } from './helpers';

/**
 * Seed values (prisma/seed-data.ts): unit prices ST-001 25, PP-001 120, ST-004 45, IT-003 189, CL-001 55,
 * budget for fiscal year 2027 (พ.ศ. 2570) = 30,000 บาท (state budget 20,000 + revenue 10,000).
 * Fund: REQ 1, 3 = งบประมาณแผ่นดิน; REQ 2, 4, 5 = เงินรายได้.
 * Oct 2026: REQ 1 (ST-001×4, PP-001×12 = 1,540) + REQ 2 (ST-004×2 = 90)              = 1,630
 * Nov 2026: REQ 3 (IT-003×2 = 378) + REQ 4 (ST-001×6, PP-001×18 = 2,310) + REQ 5 (CL-001×5 = 275) = 2,963
 */
describe('Department head: yearly report, breakdown, budget (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestContext();
  });
  afterAll(() => ctx.close());

  it('GET /reports/yearly totals the fiscal year (Oct–Sep) in quantity and baht', async () => {
    const { body } = await ctx.as('head').get('/reports/yearly?fiscalYear=2027').expect(200);
    expect(body.fiscalYear).toBe(2027);
    expect(body.months).toHaveLength(12);
    expect(body.months[0]).toEqual({
      year: 2026,
      month: 10,
      requisitionCount: 2,
      issuedQuantity: 18,
      issuedValue: 1630,
    });
    expect(body.months[1]).toEqual({
      year: 2026,
      month: 11,
      requisitionCount: 3,
      issuedQuantity: 31,
      issuedValue: 2963,
    });
    expect(body.totalIssuedValue).toBe(4593);
    expect(body.budget).toBe(30000);
    expect(body.remainingBudget).toBe(25407);
    // ปีงบ 2570: งบแผ่นดิน 20,000 (REQ 1, 3) และเงินรายได้ 10,000 (REQ 2, 4, 5)
    expect(body.funds).toEqual([
      { fundSource: 'STATE_BUDGET', budget: 20000, spent: 1918, remaining: 18082 },
      { fundSource: 'REVENUE', budget: 10000, spent: 2675, remaining: 7325 },
    ]);
    expect(body.unspecifiedFundValue).toBe(0);
    const pp001 = body.summary.find((r: { materialCode: string }) => r.materialCode === 'PP-001');
    expect(pp001).toMatchObject({ issued: 30, unitPrice: 120, issuedValue: 3600 });
  });

  it('a fiscal year without a budget returns null budget', async () => {
    const { body } = await ctx.as('officer').get('/reports/yearly?fiscalYear=2026').expect(200);
    expect(body).toMatchObject({ budget: null, remainingBudget: null, totalIssuedValue: 0 });
  });

  it('GET /reports/breakdown groups a month by requester and by place, most valuable first', async () => {
    const { body } = await ctx
      .as('head')
      .get('/reports/breakdown?fiscalYear=2027&month=11')
      .expect(200);
    expect(body.byRequester).toEqual([
      {
        requesterId: 2,
        requesterName: 'อ.สมหญิง รักเรียน',
        requisitionCount: 1,
        issuedQuantity: 24,
        issuedValue: 2310,
        stateBudgetValue: 0,
        revenueValue: 2310,
      },
      {
        requesterId: 1,
        requesterName: 'อ.สมชาย ใจดี',
        requisitionCount: 2,
        issuedQuantity: 7,
        issuedValue: 653,
        stateBudgetValue: 378,
        revenueValue: 275,
      },
    ]);
    expect(
      body.byLocation.map((r: { location: string; issuedValue: number }) => [
        r.location,
        r.issuedValue,
      ]),
    ).toEqual([
      ['SC2-305', 2310],
      ['งานราชการ', 378],
      ['ลานกิจกรรมหน้าคณะวิทยาศาสตร์ (งานวันวิทยาศาสตร์)', 275],
    ]);
  });

  it('GET /reports/breakdown for the whole fiscal year', async () => {
    const { body } = await ctx.as('head').get('/reports/breakdown?fiscalYear=2027').expect(200);
    expect(body.month).toBeNull();
    const total = body.byRequester.reduce(
      (s: number, r: { issuedValue: number }) => s + r.issuedValue,
      0,
    );
    expect(total).toBe(4593);
  });

  it('GET /reports/breakdown also groups by material category and by fund source', async () => {
    const { body } = await ctx.as('head').get('/reports/breakdown?fiscalYear=2027').expect(200);
    expect(
      body.byCategory.map(
        (r: { categoryName: string; requisitionCount: number; issuedValue: number }) => [
          r.categoryName,
          r.requisitionCount,
          r.issuedValue,
        ],
      ),
    ).toEqual([
      ['กระดาษ', 2, 3600],
      ['อุปกรณ์คอมพิวเตอร์และไฟฟ้า', 1, 378],
      ['เครื่องเขียน', 3, 340],
      ['วัสดุงานบ้านงานครัว', 1, 275],
    ]);
    expect(body.byFund).toEqual([
      expect.objectContaining({ fundSource: 'REVENUE', requisitionCount: 3, issuedValue: 2675 }),
      expect.objectContaining({
        fundSource: 'STATE_BUDGET',
        requisitionCount: 2,
        issuedValue: 1918,
      }),
    ]);
  });

  it('the head sets both fund budgets; the dashboard compares spending with them', async () => {
    const res = await ctx
      .as('head')
      .put('/dashboard/budget/2027', { stateBudget: 40000.5, revenue: null })
      .expect(200);
    expect(res.body).toEqual({ fiscalYear: 2027, stateBudget: 40000.5, revenue: null });
    const { body } = await ctx.as('head').get('/dashboard').expect(200);
    expect(body.budget.months).toHaveLength(12);
    if (body.budget.fiscalYear === 2027) {
      expect(body.budget).toMatchObject({ amount: 40000.5, spent: 4593, remaining: 35407.5 });
      expect(body.budget.funds).toEqual([
        { fundSource: 'STATE_BUDGET', budget: 40000.5, spent: 1918, remaining: 38082.5 },
        { fundSource: 'REVENUE', budget: null, spent: 2675, remaining: null },
      ]);
      expect(body.leaders).toMatchObject({
        totalIssuedValue: 4593,
        requester: { name: 'อ.สมหญิง รักเรียน', issuedValue: 2400 },
        category: { name: 'กระดาษ', issuedValue: 3600 },
        location: { name: 'SC2-305', issuedValue: 2310 },
      });
    }
  });

  it('only the head can set the budget, and the amounts are validated', async () => {
    expectError(
      (
        await ctx
          .as('officer')
          .put('/dashboard/budget/2027', { stateBudget: 1, revenue: 1 })
          .expect(403)
      ).body,
      'FORBIDDEN',
    );
    await ctx
      .as('head')
      .put('/dashboard/budget/2027', { stateBudget: -1, revenue: null })
      .expect(400);
    await ctx
      .as('head')
      .put('/dashboard/budget/2027', { stateBudget: 1, revenue: 1.234 })
      .expect(400);
    await ctx.as('head').put('/dashboard/budget/2027', { amount: 1 }).expect(400);
  });

  it('GET /reports/breakdown/requesters/:id lists what one requester was issued, by material and by requisition', async () => {
    const { body } = await ctx
      .as('head')
      .get('/reports/breakdown/requesters/2?fiscalYear=2027')
      .expect(200);
    expect(body).toMatchObject({
      fiscalYear: 2027,
      month: null,
      requesterId: 2,
      requesterName: 'อ.สมหญิง รักเรียน',
      requisitionCount: 2,
      issuedQuantity: 26,
      issuedValue: 2400,
      stateBudgetValue: 0,
      revenueValue: 2400,
    });
    expect(
      body.materials.map(
        (m: { code: string; issuedQuantity: number; unitPrice: number; issuedValue: number }) => [
          m.code,
          m.issuedQuantity,
          m.unitPrice,
          m.issuedValue,
        ],
      ),
    ).toEqual([
      ['PP-001', 18, 120, 2160],
      ['ST-001', 6, 25, 150],
      ['ST-004', 2, 45, 90],
    ]);
    expect(body.requisitions).toHaveLength(2);
    expect(body.requisitions.map((r: { issuedValue: number }) => r.issuedValue)).toEqual([
      90, 2310,
    ]);
    expect(body.requisitions[1].items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'PP-001', issuedQuantity: 18, issuedValue: 2160 }),
      ]),
    );
  });

  it('requester detail follows the month filter, 404s for an unknown user and is staff-only', async () => {
    const { body } = await ctx
      .as('head')
      .get('/reports/breakdown/requesters/2?fiscalYear=2027&month=10')
      .expect(200);
    expect(body).toMatchObject({ month: 10, requisitionCount: 1, issuedValue: 90 });
    await ctx.as('head').get('/reports/breakdown/requesters/999?fiscalYear=2027').expect(404);
    await ctx.as('requester1').get('/reports/breakdown/requesters/1?fiscalYear=2027').expect(403);
  });
});
