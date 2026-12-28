import sharp from 'sharp';
import { bangkokDateString, bangkokParts } from '../src/common/time/bangkok';
import { fiscalYearOf } from '../src/reports/fiscal-year';
import { API, createTestContext, expectError, TestContext } from './helpers';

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
    // 4.35 * 100 is not exact in floating point but is a valid amount
    await ctx
      .as('head')
      .put('/dashboard/budget/2027', { stateBudget: 4.35, revenue: null })
      .expect(200);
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

describe('Department head: delivered requisitions, prices and access (e2e)', () => {
  let ctx: TestContext;
  let requisitionId: number;
  let photoUrl: string;
  let unpricedId: number;
  const fiscalYear = fiscalYearOf(new Date());
  const { month } = bangkokParts(new Date());
  const read = async (url: string) => (await ctx.as('head').get(url).expect(200)).body;
  const yearly = () => read(`/reports/yearly?fiscalYear=${fiscalYear}`);
  let yearlyBefore: Awaited<ReturnType<typeof yearly>>;
  let dashboardBefore: Awaited<ReturnType<typeof yearly>>;

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx
      .as('officer')
      .patch('/materials/5', {
        code: 'ST-005',
        name: 'ปากกาลูกลื่น สีน้ำเงิน',
        categoryId: 1,
        unit: 'ด้าม',
        unitPrice: 12.57,
      })
      .expect(200);
    const unpriced = await ctx
      .as('officer')
      .post('/materials', {
        code: 'QA-NOPRICE',
        name: 'วัสดุไม่มีราคา',
        categoryId: 1,
        unit: 'ชิ้น',
        openingQuantity: 5,
      })
      .expect(201);
    expect(unpriced.body.unitPrice).toBeNull();
    unpricedId = unpriced.body.id;
    await ctx.as('officer').post('/stock-receipts', { materialId: 5, quantity: 3, fundSource: 'REVENUE' }).expect(201);
    await ctx.as('officer').post('/stock-receipts', { materialId: unpricedId, quantity: 2, fundSource: 'REVENUE' }).expect(201);
    yearlyBefore = await yearly();
    dashboardBefore = await read('/dashboard');

    const created = await ctx
      .as('requester1')
      .createRequisition({
        type: 'ROOM_ACTIVITY',
        roomId: 1,
        fulfillmentMethod: 'DELIVERY',
        delivery: {
          roomId: 2,
          date: bangkokDateString(new Date()),
          slot: 'ANY',
          handoverMethod: 'DROP_OFF',
        },
        items: [
          { materialId: 5, requestedQty: 3 },
          { materialId: unpricedId, requestedQty: 2 },
        ],
      })
      .expect(201);
    requisitionId = created.body.id;
    await ctx
      .as('officer')
      .post(`/requisitions/${requisitionId}/acknowledge`, {
        fundSource: 'REVENUE',
        items: [
          { materialId: 5, issuedQty: 3 },
          { materialId: unpricedId, issuedQty: 2 },
        ],
      })
      .expect(200);
    await ctx.as('officer').post(`/requisitions/${requisitionId}/prepare`).expect(200);
    await ctx.as('courier1').put('/couriers/me/availability', { available: true }).expect(200);
    await ctx.as('courier1').post(`/deliveries/${requisitionId}/accept`).expect(200);
    await ctx.as('courier1').post(`/deliveries/${requisitionId}/start`).expect(200);
    const png = await sharp({
      create: { width: 40, height: 30, channels: 3, background: '#cccccc' },
    })
      .png()
      .toBuffer();
    const delivered = await ctx
      .as('courier1')
      .post(`/deliveries/${requisitionId}/deliver`)
      .attach('photos', png, 'photo.png')
      .expect(200);
    expect(delivered.body).toMatchObject({ status: 'DELIVERED', fundSource: 'REVENUE' });
    photoUrl = delivered.body.delivery.photos[0].url;
  });
  afterAll(() => ctx.close());

  it('counts a delivered requisition in the yearly report (satang price; no price = 0)', async () => {
    const after = await yearly();
    expect(after.totalIssuedValue).toBeCloseTo(yearlyBefore.totalIssuedValue + 37.71, 2);
    const inMonth = (body: typeof after) =>
      body.months.find((m: { month: number }) => m.month === month);
    expect(inMonth(after).issuedQuantity).toBe(inMonth(yearlyBefore).issuedQuantity + 5);
    expect(inMonth(after).requisitionCount).toBe(inMonth(yearlyBefore).requisitionCount + 1);
    const row = (materialId: number) =>
      after.summary.find((r: { materialId: number }) => r.materialId === materialId);
    expect(row(5)).toMatchObject({ issued: 3, unitPrice: 12.57, issuedValue: 37.71 });
    expect(row(unpricedId)).toMatchObject({ issued: 2, unitPrice: 0, issuedValue: 0 });
  });

  it('counts a delivered requisition in the breakdown', async () => {
    const body = await read(
      `/reports/breakdown/requesters/1?fiscalYear=${fiscalYear}&month=${month}`,
    );
    const requisition = body.requisitions.find((r: { id: number }) => r.id === requisitionId);
    expect(requisition).toMatchObject({ fundSource: 'REVENUE', issuedValue: 37.71 });
    const breakdown = await read(`/reports/breakdown?fiscalYear=${fiscalYear}&month=${month}`);
    expect(
      breakdown.byRequester.some((r: { requesterId: number }) => r.requesterId === 1),
    ).toBe(true);
  });

  it('counts a delivered requisition in the dashboard', async () => {
    const after = await read('/dashboard');
    expect(after.budget.spent).toBeCloseTo(dashboardBefore.budget.spent + 37.71, 2);
    expect(after.monthlyTrend[5].requisitionCount).toBe(
      dashboardBefore.monthlyTrend[5].requisitionCount + 1,
    );
    expect(after.monthlyTrend[5].issuedQuantity).toBe(
      dashboardBefore.monthlyTrend[5].issuedQuantity + 5,
    );
    expect(after.topMaterialsThisMonth).toEqual(
      expect.arrayContaining([expect.objectContaining({ materialId: 5, issuedQuantity: 3 })]),
    );
  });

  it.each([
    ['get', '/requisitions'],
    ['get', '/requisitions/1'],
    ['get', '/requisitions/mine'],
    ['post', '/requisitions/6/acknowledge'],
    ['post', '/requisitions/6/prepare'],
    ['post', '/requisitions/6/cancel'],
    ['patch', '/requisitions/1/location'],
    ['get', '/requisitions/1/pdf'],
    ['post', '/requisitions/1/pdf'],
    ['get', '/requisition-signatures'],
    ['get', '/deliveries'],
    ['get', '/deliveries/1'],
    ['post', '/deliveries/1/accept'],
    ['post', '/deliveries/1/release'],
    ['post', '/deliveries/1/start'],
    ['post', '/deliveries/1/deliver'],
    ['post', '/materials'],
    ['patch', '/materials/1'],
    ['get', '/stock-receipts'],
    ['get', '/purchase-requests'],
    ['post', '/purchase-requests'],
    ['patch', '/purchase-requests/2/status'],
    ['patch', '/auth/me'],
  ] as const)('the head cannot %s %s', async (method, path) => {
    const res = await ctx
      .as('head')
      [method](path, method === 'get' ? undefined : {})
      .expect(403);
    expectError(res.body, 'FORBIDDEN');
  });

  it('the head cannot send requisitions, delete materials, set signatures or see delivery photos', async () => {
    await ctx.as('head').createRequisition({}).expect(403);
    const auth = { Authorization: `Bearer ${ctx.tokens.head}` };
    await ctx.http().delete(`${API}/materials/1`).set(auth).expect(403);
    await ctx.http().put(`${API}/requisition-signatures/approver`).set(auth).expect(403);
    await ctx.http().put(`${API}/requisition-signatures/officer`).set(auth).expect(403);
    await ctx.as('head').get(photoUrl).expect(404);
  });

  it.each(['requester1', 'officer', 'courier1'] as const)(
    '%s cannot use the head-only endpoints',
    async (who) => {
      await ctx.as(who).get('/dashboard').expect(403);
      await ctx
        .as(who)
        .put('/dashboard/budget/2027', { stateBudget: 1, revenue: 1 })
        .expect(403);
    },
  );

  it.each(['/reports/yearly?fiscalYear=2027', '/reports/breakdown?fiscalYear=2027'])(
    'couriers and requesters cannot read %s',
    async (url) => {
      await ctx.as('courier1').get(url).expect(403);
      await ctx.as('requester1').get(url).expect(403);
    },
  );

  it('accepts price and reorder point together with every other field in multipart', async () => {
    const res = await ctx
      .as('officer')
      .post('/materials')
      .field('code', 'QA-MULTI')
      .field('name', 'วัสดุ multipart')
      .field('categoryId', '1')
      .field('unit', 'ชิ้น')
      .field('model', 'M1')
      .field('imageUrl', 'https://example.com/a.png')
      .field('openingQuantity', '7')
      .field('unitPrice', '12.57')
      .field('reorderPoint', '7')
      .expect(201);
    expect(res.body).toMatchObject({ unitPrice: 12.57, reorderPoint: 7, lowStock: true });
    const invalid = await ctx
      .as('officer')
      .patch(`/materials/${res.body.id}`, {
        code: 'QA-MULTI',
        name: 'วัสดุ multipart',
        categoryId: 1,
        unit: 'ชิ้น',
        reorderPoint: 4,
      })
      .expect(400);
    expect(invalid.body.error.details).toEqual([expect.objectContaining({ field: 'reorderPoint' })]);
    const edited = await ctx
      .as('officer')
      .patch(`/materials/${res.body.id}`)
      .field('code', 'QA-MULTI')
      .field('name', 'วัสดุ multipart')
      .field('categoryId', '1')
      .field('unit', 'ชิ้น')
      .field('reorderPoint', '5')
      .expect(200);
    expect(edited.body).toMatchObject({ unitPrice: 12.57, reorderPoint: 5, lowStock: false });
  });
});
