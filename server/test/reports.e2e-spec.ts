import { bangkokParts } from '../src/common/time/bangkok';
import { BANGKOK_ISO, createTestContext, expectError, TestContext } from './helpers';

type Row = {
  materialCode: string;
  carriedOver: number;
  received: number;
  issued: number;
  closing: number;
  requested: number;
};
const byCode = (summary: Row[]) =>
  Object.fromEntries(
    summary.map((r) => [r.materialCode, [r.carriedOver, r.received, r.issued, r.closing]]),
  );

/** Seed opening stock per material code (04 §4.3). */
const OPENING: Record<string, number> = {
  'ST-001': 40,
  'ST-002': 20,
  'PP-001': 20,
  'ST-004': 10,
  'ST-005': 100,
  'ST-006': 15,
  'PP-002': 5,
  'PP-003': 12,
  'PP-004': 50,
  'IT-001': 24,
  'IT-002': 24,
  'IT-003': 3,
  'IT-004': 4,
  'CL-001': 30,
  'CL-002': 6,
};

describe('GET /reports/monthly (F3, 04 §4.4) (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestContext();
  });
  afterAll(() => ctx.close());

  const report = async (year: number, month: number) =>
    (await ctx.as('officer').get(`/reports/monthly?year=${year}&month=${month}`).expect(200)).body;

  it('Sep 2026: opening stock + PP-001 receipt counted as received; no requisitions', async () => {
    const r = await report(2026, 9);
    expect(r.year).toBe(2026);
    expect(r.month).toBe(9);
    expect(r.summary).toHaveLength(15);
    expect(r.requisitions).toEqual([]);
    expect(r.purchaseRequestCount).toBe(0);
    const rows = byCode(r.summary);
    for (const [code, qty] of Object.entries(OPENING)) {
      const received = code === 'PP-001' ? qty + 10 : qty;
      expect([code, ...rows[code]]).toEqual([code, 0, received, 0, received]);
    }
  });

  it('Oct 2026: requisitions 1 and 2', async () => {
    const r = await report(2026, 10);
    const rows = byCode(r.summary);
    expect(rows['ST-001']).toEqual([40, 0, 4, 36]);
    expect(rows['PP-001']).toEqual([30, 0, 12, 18]);
    expect(rows['ST-004']).toEqual([10, 0, 2, 8]);
    expect(rows['ST-002']).toEqual([20, 0, 0, 20]);
    expect(r.requisitions.map((x: { number: string }) => x.number)).toEqual([
      'REQ-202610-0001',
      'REQ-202610-0002',
    ]);
  });

  it('Nov 2026: contract values and requisitions 3, 4, 5', async () => {
    const r = await report(2026, 11);
    expect(r.purchaseRequestCount).toBe(1);
    const rows = byCode(r.summary);
    expect(rows['ST-001']).toEqual([36, 0, 6, 30]);
    expect(rows['PP-001']).toEqual([18, 0, 18, 0]);
    expect(rows['IT-003']).toEqual([3, 0, 2, 1]);
    expect(rows['CL-001']).toEqual([30, 0, 5, 25]);
    expect(r.requisitions).toEqual([
      {
        requisitionId: 3,
        number: 'REQ-202611-0001',
        requester: { id: 1, name: 'อ.สมชาย ใจดี' },
        location: '',
        issuedAt: '2026-11-04T11:00:00+07:00',
        items: [{ materialName: 'แฟลชไดรฟ์', unit: 'อัน', issuedQty: 2 }],
      },
      {
        requisitionId: 4,
        number: 'REQ-202611-0002',
        requester: { id: 2, name: 'อ.สมหญิง รักเรียน' },
        location: 'SC2-305',
        issuedAt: '2026-11-14T13:00:00+07:00',
        items: [
          { materialName: 'ปากกาไวท์บอร์ด สีน้ำเงิน', unit: 'ด้าม', issuedQty: 6 },
          { materialName: 'กระดาษ A4 80 แกรม', unit: 'รีม', issuedQty: 18 },
        ],
      },
      {
        requisitionId: 5,
        number: 'REQ-202611-0003',
        requester: { id: 1, name: 'อ.สมชาย ใจดี' },
        location: 'ลานกิจกรรมหน้าคณะวิทยาศาสตร์ (งานวันวิทยาศาสตร์)',
        issuedAt: '2026-11-21T10:00:00+07:00',
        items: [{ materialName: 'กระดาษชำระม้วนใหญ่', unit: 'ม้วน', issuedQty: 5 }],
      },
    ]);
  });

  it('summary lists every material sorted by name', async () => {
    const r = await report(2026, 11);
    expect(r.summary.map((s: Row) => s.materialCode)).toEqual([
      'PP-002',
      'PP-001',
      'CL-001',
      'PP-003',
      'PP-004',
      'IT-001',
      'IT-002',
      'CL-002',
      'IT-004',
      'ST-005',
      'ST-002',
      'ST-001',
      'ST-004',
      'ST-006',
      'IT-003',
    ]);
    expect(r.summary[0]).toEqual({
      materialId: 7,
      materialCode: 'PP-002',
      materialName: 'กระดาษ A3 80 แกรม',
      unit: 'รีม',
      carriedOver: 5,
      received: 0,
      issued: 0,
      closing: 5,
      requested: 0,
    });
  });

  it('Dec 2026 before the demo: carried over only, no requisitions (PENDING req 6 not counted)', async () => {
    const r = await report(2026, 12);
    expect(r.requisitions).toEqual([]);
    expect(r.purchaseRequestCount).toBe(0);
    expect(r.summary.find((row: Row) => row.materialCode === 'ST-001')).toMatchObject({
      requested: 2,
      issued: 0,
    });
    const rows = byCode(r.summary);
    expect(rows['ST-001']).toEqual([30, 0, 0, 30]);
    expect(rows['PP-001']).toEqual([0, 0, 0, 0]);
    expect(rows['IT-003']).toEqual([1, 0, 0, 1]);
  });

  it('after acknowledging + receiving now, the current month shows them; cancelled ones never count', async () => {
    const now = bangkokParts(new Date());
    const before = await report(now.year, now.month);
    const cancelled = await ctx
      .as('requester1')
      .createRequisition({
        type: 'OFFICIAL',
        items: [{ materialId: 2, requestedQty: 1 }],
      })
      .expect(201);
    await ctx.as('requester1').post(`/requisitions/${cancelled.body.id}/cancel`).expect(200);
    await ctx
      .as('officer')
      .post('/requisitions/6/acknowledge', {
        fundSource: 'STATE_BUDGET',
        items: [{ materialId: 1, issuedQty: 2 }],
      })
      .expect(200);
    await ctx.as('officer').post('/stock-receipts', { materialId: 3, quantity: 50 }).expect(201);
    const cancelledPurchase = await ctx
      .as('requester1')
      .post('/purchase-requests', {
        requisitionType: 'OFFICIAL',
        materialName: 'แฟ้มเอกสาร',
        unit: 'อัน',
        quantity: 3,
        reason: 'ใช้เก็บเอกสาร',
        neededDate: '2026-12-31',
      })
      .expect(201);
    await ctx
      .as('requester1')
      .post(`/purchase-requests/${cancelledPurchase.body.id}/cancel`)
      .expect(200);

    const r = await report(now.year, now.month);
    expect(r.purchaseRequestCount).toBe(before.purchaseRequestCount);
    expect(r.requisitions).toHaveLength(1);
    expect(r.requisitions[0]).toMatchObject({
      requisitionId: 6,
      number: 'REQ-202612-0001',
      location: 'SC2-305',
      issuedAt: expect.stringMatching(BANGKOK_ISO),
      items: [{ materialName: 'ปากกาไวท์บอร์ด สีน้ำเงิน', unit: 'ด้าม', issuedQty: 2 }],
    });
    const rows = byCode(r.summary);
    expect(rows['ST-001'][2]).toBe(2);
    expect(rows['ST-001'][3]).toBe(28);
    expect(rows['PP-001'][1]).toBe(50);
    expect(rows['PP-001'][3]).toBe(50);
    expect(rows['ST-002'][2]).toBe(0);
    expect(r.summary.find((row: Row) => row.materialCode === 'ST-002')).toMatchObject({
      requested: 0,
    });
    // Nov is unaffected
    expect(byCode((await report(2026, 11)).summary)['ST-001']).toEqual([36, 0, 6, 30]);
  });

  it('counts a purchase request in its completion month using Bangkok time', async () => {
    await ctx.prisma.purchaseRequest.update({
      where: { id: 1 },
      data: { completedAt: new Date('2026-12-01T00:00:00+07:00') },
    });

    expect((await report(2026, 11)).purchaseRequestCount).toBe(0);
    expect((await report(2026, 12)).purchaseRequestCount).toBe(1);
  });

  it.each([
    'year=2026',
    'month=11',
    'year=2026&month=0',
    'year=2026&month=13',
    'year=abc&month=1',
    'year=2026&month=1.5',
  ])('invalid query %s -> 400', async (q) => {
    expectError(
      (await ctx.as('officer').get(`/reports/monthly?${q}`).expect(400)).body,
      'VALIDATION_ERROR',
    );
  });
});
