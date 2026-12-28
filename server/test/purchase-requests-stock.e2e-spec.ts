import { bangkokDateString } from '../src/common/time/bangkok';
import { BANGKOK_ISO, createTestContext, expectError, TestContext } from './helpers';

const daysFromNow = (d: number) => bangkokDateString(new Date(Date.now() + d * 86_400_000));
/** Where the materials will be used (required, copied to the requisition created on DONE). */
const USE = { requisitionType: 'ROOM_ACTIVITY', roomId: 1 } as const;

describe('Purchase requests (F2) and stock receipts (F6) (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestContext();
  });
  afterAll(() => ctx.close());

  describe('POST /purchase-requests', () => {
    it('material in the system: name and unit filled from the material, status PENDING', async () => {
      const res = await ctx
        .as('requester1')
        .post('/purchase-requests', {
          ...USE,
          materialId: 3,
          quantity: 10,
          reason: 'ใช้ในงานสัมมนาปลายภาค',
          neededDate: daysFromNow(14),
        })
        .expect(201);
      expect(res.body).toEqual({
        id: 3,
        requester: { id: 1, name: 'อ.สมชาย ใจดี' },
        materialId: 3,
        materialName: 'กระดาษ A4 80 แกรม',
        spec: null,
        unit: 'รีม',
        quantity: 10,
        items: [
          {
            materialId: 3,
            materialName: 'กระดาษ A4 80 แกรม',
            spec: null,
            unit: 'รีม',
            quantity: 10,
          },
        ],
        reason: 'ใช้ในงานสัมมนาปลายภาค',
        neededDate: daysFromNow(14),
        requisitionType: 'ROOM_ACTIVITY',
        room: { id: 1, name: 'SC2-201' },
        otherLocation: null,
        officialTask: null,
        location: 'SC2-201',
        requisition: null,
        status: 'PENDING',
        createdAt: expect.stringMatching(BANGKOK_ISO),
        startedAt: null,
        startedBy: null,
        completedAt: null,
        completedBy: null,
        cancelledAt: null,
      });
    });

    it('material not in the system', async () => {
      const res = await ctx
        .as('requester2')
        .post('/purchase-requests', {
          ...USE,
          materialName: 'ปากกาเลเซอร์พรีเซนต์',
          spec: 'แบบชาร์จ USB-C',
          unit: 'อัน',
          quantity: 2,
          reason: 'ใช้สอนในห้องบรรยาย',
          neededDate: daysFromNow(30),
        })
        .expect(201);
      expect(res.body).toMatchObject({
        materialId: null,
        materialName: 'ปากกาเลเซอร์พรีเซนต์',
        spec: 'แบบชาร์จ USB-C',
        unit: 'อัน',
      });
    });

    it('materialId wins when both are sent; neededDate today is allowed', async () => {
      const res = await ctx
        .as('requester1')
        .post('/purchase-requests', {
          ...USE,
          materialId: 12,
          materialName: 'อื่น',
          quantity: 50,
          reason: 'สำรอง',
          neededDate: daysFromNow(0),
        })
        .expect(201);
      expect(res.body).toMatchObject({ materialId: 12, materialName: 'แฟลชไดรฟ์', unit: 'อัน' });
    });

    it.each([
      [
        'neither materialId nor materialName (BR-10)',
        { quantity: 1, reason: 'x', neededDate: daysFromNow(1) },
        'materialName',
      ],
      [
        'neededDate in the past',
        { materialId: 3, quantity: 1, reason: 'x', neededDate: daysFromNow(-1) },
        'neededDate',
      ],
      [
        'neededDate malformed',
        { materialId: 3, quantity: 1, reason: 'x', neededDate: '15/12/2026' },
        'neededDate',
      ],
      [
        'quantity 0 (BR-2)',
        { materialId: 3, quantity: 0, reason: 'x', neededDate: daysFromNow(1) },
        'quantity',
      ],
      ['missing reason', { materialId: 3, quantity: 1, neededDate: daysFromNow(1) }, 'reason'],
      [
        'unknown materialId',
        { materialId: 999, quantity: 1, reason: 'x', neededDate: daysFromNow(1) },
        'materialId',
      ],
    ])('400: %s', async (_name, body, field) => {
      const res = await ctx
        .as('requester1')
        .post('/purchase-requests', { ...USE, ...body })
        .expect(400);
      expectError(res.body, 'VALIDATION_ERROR');
      expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
    });

    it('400 when the requested quantity is not more than available (BR-15)', async () => {
      const { available } = await ctx.stockOf(1);
      expect(available).toBeGreaterThan(1);
      const base = { ...USE, reason: 'x', neededDate: daysFromNow(1) };
      const equal = await ctx
        .as('requester1')
        .post('/purchase-requests', { ...base, materialId: 1, quantity: available })
        .expect(400);
      expectError(equal.body, 'VALIDATION_ERROR');
      expect(equal.body.error.details).toEqual([
        {
          field: 'quantity',
          message: `ยอดที่เบิกได้ยังมี ${available} ด้าม จำนวนที่ขอจัดซื้อเพิ่มต้องมากกว่ายอดที่เบิกได้`,
        },
      ]);
      // repeated lines of the same material are summed before comparing; free-text lines are skipped
      const split = await ctx
        .as('requester1')
        .post('/purchase-requests', {
          ...base,
          materialId: 1,
          quantity: 1,
          additionalItems: [
            { materialName: 'ของใหม่', quantity: 1 },
            { materialId: 1, quantity: available - 1 },
          ],
        })
        .expect(400);
      expect(split.body.error.details.map((d: { field: string }) => d.field)).toEqual([
        'quantity',
        'additionalItems[1].quantity',
      ]);
    });

    it.each([
      ['missing requisitionType', { requisitionType: undefined }, 'requisitionType'],
      ['ROOM_ACTIVITY without room or place (BR-3)', { roomId: null }, 'otherLocation'],
      ['unknown room', { roomId: 999 }, 'roomId'],
    ])('400: %s', async (_name, override, field) => {
      const body = {
        ...USE,
        materialId: 3,
        quantity: 1,
        reason: 'x',
        neededDate: daysFromNow(1),
        ...override,
      };
      const res = await ctx.as('requester1').post('/purchase-requests', body).expect(400);
      expectError(res.body, 'VALIDATION_ERROR');
      expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual([field]);
    });
  });

  describe('lists, detail, status', () => {
    it('GET /purchase-requests/mine — own only, newest first', async () => {
      const res = await ctx.as('requester1').get('/purchase-requests/mine').expect(200);
      expect(res.body.items.map((p: { id: number }) => p.id)).toEqual([5, 3, 2]);
      expect(res.body).toMatchObject({ total: 3, page: 1, pageSize: 20 });
    });

    it('GET /purchase-requests (officer) — PENDING first, then newest; status filter', async () => {
      const all = await ctx.as('officer').get('/purchase-requests').expect(200);
      expect(all.body.items.map((p: { id: number }) => p.id)).toEqual([5, 4, 3, 2, 1]);
      const done = await ctx.as('officer').get('/purchase-requests?status=DONE').expect(200);
      expect(done.body.items.map((p: { id: number }) => p.id)).toEqual([1]);
      expect(done.body.items[0]).toMatchObject({
        materialId: null,
        materialName: 'ปากกาไวท์บอร์ด สีดำ',
        status: 'DONE',
        neededDate: '2026-11-30',
        completedAt: '2026-11-25T10:00:00+07:00',
        completedBy: { id: 3, name: 'คุณมานี มีของ' },
      });
      await ctx.as('officer').get('/purchase-requests?status=CLOSED').expect(400);
    });

    it('combines officer list filters before pagination', async () => {
      const officer = ctx.as('officer');
      const filters = new URLSearchParams({
        status: 'PENDING',
        month: '2026-12',
        requester: 'สมชาย',
        location: 'sc2-201',
        material: 'กระดาษ',
        pageSize: '1',
      });
      const result = await officer.get(`/purchase-requests?${filters}`).expect(200);
      expect(result.body.total).toBeGreaterThan(0);
      expect(result.body.items).toMatchObject([{ location: 'SC2-201', materialName: 'กระดาษ A4 80 แกรม' }]);

      filters.set('month', '2026-09');
      const empty = await officer.get(`/purchase-requests?${filters}`).expect(200);
      expect(empty.body).toMatchObject({ total: 0, items: [] });
      await officer.get('/purchase-requests?month=2026-13').expect(400);
    });

    it("GET /purchase-requests/{id}: owner + officer OK, someone else's -> 404 (BR-9)", async () => {
      await ctx.as('requester1').get('/purchase-requests/2').expect(200);
      await ctx.as('officer').get('/purchase-requests/2').expect(200);
      expectError(
        (await ctx.as('requester2').get('/purchase-requests/2').expect(404)).body,
        'NOT_FOUND',
      );
    });

    it('requires start before completion and keeps both transition timestamps', async () => {
      const officer = ctx.as('officer');
      const uri = '/purchase-requests/2/status';
      const skipped = await officer.patch(uri, { status: 'DONE' }).expect(409);
      expectError(skipped.body, 'INVALID_STATUS_TRANSITION');

      const started = await officer.patch(uri, { status: 'IN_PROGRESS' }).expect(200);
      expect(started.body).toMatchObject({
        status: 'IN_PROGRESS',
        startedAt: expect.stringMatching(BANGKOK_ISO),
        startedBy: { id: 3, name: 'คุณมานี มีของ' },
        completedAt: null,
      });
      await officer.patch(uri, { status: 'IN_PROGRESS' }).expect(409);
      const active = await officer.get('/purchase-requests?status=IN_PROGRESS').expect(200);
      expect(active.body.items.map((request: { id: number }) => request.id)).toEqual([2]);
      const own = await ctx.as('requester1').get('/purchase-requests/2').expect(200);
      expect(own.body.status).toBe('IN_PROGRESS');

      // DONE is refused while available < requested: the officer must record the receipt first
      const detail = await officer.get('/purchase-requests/2').expect(200);
      expect(detail.body.completionShortages).toEqual([
        { materialId: 3, materialName: 'กระดาษ A4 80 แกรม', requestedQty: 20, available: 0 },
      ]);
      const short = await officer.patch(uri, { status: 'DONE' }).expect(409);
      expect(short.body.error).toMatchObject({
        code: 'INSUFFICIENT_AVAILABLE',
        items: [{ materialId: 3, requestedQty: 20, available: 0 }],
      });
      expect((await officer.get('/purchase-requests/2')).body.status).toBe('IN_PROGRESS');
      expect(await ctx.stockOf(3)).toEqual({ balance: 0, available: 0 });

      // the officer ordered more than requested: 25 received, 20 reserved for the requester
      const receiptsBefore = (await officer.get('/stock-receipts?materialId=3')).body.total;
      await officer
        .post('/stock-receipts', { materialId: 3, quantity: 25, receivedAt: daysFromNow(0) })
        .expect(201);
      expect((await officer.get('/purchase-requests/2')).body.completionShortages).toEqual([]);

      const res = await officer.patch(uri, { status: 'DONE' }).expect(200);
      expect(res.body).toMatchObject({
        id: 2,
        status: 'DONE',
        startedAt: started.body.startedAt,
        completedAt: expect.stringMatching(BANGKOK_ISO),
        completedBy: { id: 3, name: 'คุณมานี มีของ' },
        requisition: { id: expect.any(Number), status: 'PENDING' },
        completionShortages: [],
      });
      expect(await ctx.stockOf(3)).toEqual({ balance: 25, available: 5 });
      const requisition = await ctx
        .as('requester1')
        .get(`/requisitions/${res.body.requisition.id}`)
        .expect(200);
      expect(requisition.body).toMatchObject({
        number: res.body.requisition.number,
        requester: { id: 1, name: 'อ.สมชาย ใจดี' },
        type: 'ROOM_ACTIVITY',
        location: 'SC2-201',
        purpose: 'เบิกตามคำขอจัดซื้อเพิ่ม PR-0002',
        status: 'PENDING',
        purchaseRequestId: 2,
        items: [{ materialId: 3, requestedQty: 20, issuedQty: null }],
      });
      // DONE records no receipt of its own: only the officer's 25 reams
      const receipts = await officer.get('/stock-receipts?materialId=3').expect(200);
      expect(receipts.body.total).toBe(receiptsBefore + 1);
      expect(receipts.body.items[0]).toMatchObject({ quantity: 25 });
      const again = await ctx
        .as('officer')
        .patch('/purchase-requests/2/status', { status: 'DONE' })
        .expect(409);
      expect(again.body).toEqual({
        error: { code: 'INVALID_STATUS_TRANSITION', message: 'คำขอจัดซื้อเพิ่มนี้ดำเนินการเสร็จสิ้นแล้ว' },
      });
    });

    it('PATCH with an invalid body -> 400; unknown id -> 404', async () => {
      expectError(
        (
          await ctx
            .as('officer')
            .patch('/purchase-requests/3/status', { status: 'PENDING' })
            .expect(400)
        ).body,
        'VALIDATION_ERROR',
      );
      expectError(
        (await ctx.as('officer').patch('/purchase-requests/3/status', {}).expect(400)).body,
        'VALIDATION_ERROR',
      );
      expectError(
        (
          await ctx
            .as('officer')
            .patch('/purchase-requests/999/status', { status: 'DONE' })
            .expect(404)
        ).body,
        'NOT_FOUND',
      );
    });

    it('creates a single request with multiple materials and returns all lines to its owner', async () => {
      const payload = {
        ...USE,
        materialId: 3,
        quantity: 10,
        reason: 'เตรียมกิจกรรม',
        neededDate: daysFromNow(1),
        additionalItems: [{ materialName: 'กล่องเก็บเอกสาร', unit: 'ใบ', quantity: 4 }],
      };
      const result = await ctx.as('requester1').post('/purchase-requests', payload).expect(201);
      const detail = await ctx
        .as('requester1')
        .get(`/purchase-requests/${result.body.id}`)
        .expect(200);
      expect(detail.body.items).toEqual([
        { materialId: 3, materialName: 'กระดาษ A4 80 แกรม', spec: null, unit: 'รีม', quantity: 10 },
        { materialId: null, materialName: 'กล่องเก็บเอกสาร', spec: null, unit: 'ใบ', quantity: 4 },
      ]);
      await ctx.as('requester2').get(`/purchase-requests/${result.body.id}`).expect(404);
      const rejected = await ctx
        .as('requester1')
        .post('/purchase-requests', {
          ...USE,
          ...payload,
          additionalItems: [{ materialId: 999, quantity: 1 }],
        })
        .expect(400);
      expect(rejected.body.error.details[0].field).toBe('additionalItems[0].materialId');
      const list = await ctx.as('requester1').get('/purchase-requests/mine').expect(200);
      expect(list.body.total).toBe(4);
    });

    it('DONE: sums repeated materials, skips lines outside the catalogue, uses the chosen location', async () => {
      const before = { 1: await ctx.stockOf(1), 12: await ctx.stockOf(12) };
      const created = await ctx
        .as('requester2')
        .post('/purchase-requests', {
          requisitionType: 'OFFICIAL',
          materialId: 12,
          quantity: 20,
          reason: 'สำรองไว้ใช้',
          neededDate: daysFromNow(3),
          additionalItems: [
            { materialName: 'ปากกาเลเซอร์', unit: 'อัน', quantity: 1 },
            { materialId: 1, quantity: 60 },
            { materialId: 12, quantity: 30 },
          ],
        })
        .expect(201);
      expect(created.body).toMatchObject({
        requisitionType: 'OFFICIAL',
        room: null,
        officialTask: null,
        location: '',
      });
      const uri = `/purchase-requests/${created.body.id}/status`;
      await ctx.as('officer').patch(uri, { status: 'IN_PROGRESS' }).expect(200);
      expect((await ctx.as('officer').patch(uri, { status: 'IN_PROGRESS' })).status).toBe(409);
      for (const [materialId, quantity] of [
        [1, 60],
        [12, 50],
      ]) {
        await ctx
          .as('officer')
          .post('/stock-receipts', { materialId, quantity, receivedAt: daysFromNow(0) })
          .expect(201);
      }
      const done = await ctx.as('officer').patch(uri, { status: 'DONE' }).expect(200);
      expect(done.body.completionShortages).toEqual([]);

      const requisition = await ctx
        .as('requester2')
        .get(`/requisitions/${done.body.requisition.id}`)
        .expect(200);
      expect(requisition.body).toMatchObject({
        type: 'OFFICIAL',
        officialTask: null,
        location: '',
        purchaseRequestId: created.body.id,
        items: [
          { materialId: 1, requestedQty: 60 },
          { materialId: 12, requestedQty: 50 },
        ],
      });
      // only the officer's receipts add stock; the requisition reserves the same quantities
      expect(await ctx.stockOf(1)).toEqual({
        balance: before[1].balance + 60,
        available: before[1].available,
      });
      expect(await ctx.stockOf(12)).toEqual({
        balance: before[12].balance + 50,
        available: before[12].available,
      });
    });

    it('DONE on a request without requisitionType (made before this feature): no requisition, no stock change', async () => {
      const created = await ctx
        .as('requester1')
        .post('/purchase-requests', {
          ...USE,
          materialId: 2,
          quantity: 100,
          reason: 'เดิม',
          neededDate: daysFromNow(1),
        })
        .expect(201);
      await ctx.prisma.purchaseRequest.update({
        where: { id: created.body.id },
        data: { requisitionType: null, roomId: null, status: 'IN_PROGRESS' },
      });
      const before = await ctx.stockOf(2);
      const done = await ctx
        .as('officer')
        .patch(`/purchase-requests/${created.body.id}/status`, { status: 'DONE' })
        .expect(200);
      expect(done.body).toMatchObject({ requisitionType: null, location: null, requisition: null });
      expect(await ctx.stockOf(2)).toEqual(before);
    });

    it('DONE with only materials outside the catalogue: no receipt, no requisition', async () => {
      const created = await ctx
        .as('requester1')
        .post('/purchase-requests', {
          ...USE,
          materialName: 'โปรเจกเตอร์',
          unit: 'เครื่อง',
          quantity: 1,
          reason: 'ห้องใหม่',
          neededDate: daysFromNow(1),
        })
        .expect(201);
      const receiptsBefore = (await ctx.as('officer').get('/stock-receipts')).body.total;
      const uri = `/purchase-requests/${created.body.id}/status`;
      await ctx.as('officer').patch(uri, { status: 'IN_PROGRESS' }).expect(200);
      const done = await ctx.as('officer').patch(uri, { status: 'DONE' }).expect(200);
      expect(done.body.requisition).toBeNull();
      expect((await ctx.as('officer').get('/stock-receipts')).body.total).toBe(receiptsBefore);
    });
  });

  describe('stock receipts (BR-14)', () => {
    // start from the seed: the DONE tests above received stock and created requisitions
    beforeAll(() => ctx.reseed());

    it('receiving 50 reams of PP-001 makes it 50 / 50 and it can be requisitioned again', async () => {
      expect(await ctx.stockOf(3)).toEqual({ balance: 0, available: 0 });
      const res = await ctx
        .as('officer')
        .post('/stock-receipts', {
          materialId: 3,
          quantity: 50,
          receivedAt: null,
          note: 'จัดซื้อตามคำขอของ อ.สมชาย',
        })
        .expect(201);
      expect(res.body).toEqual({
        id: 2,
        materialId: 3,
        materialCode: 'PP-001',
        materialName: 'กระดาษ A4 80 แกรม',
        unit: 'รีม',
        quantity: 50,
        fundSource: 'STATE_BUDGET',
        isMonthlyOpening: false,
        receivedAt: expect.stringMatching(BANGKOK_ISO),
        note: 'จัดซื้อตามคำขอของ อ.สมชาย',
        recordedBy: { id: 3, name: 'คุณมานี มีของ' },
      });
      expect(await ctx.stockOf(3)).toEqual({ balance: 50, available: 50 });
      await ctx
        .as('requester1')
        .createRequisition({
          type: 'OFFICIAL',
          items: [{ materialId: 3, requestedQty: 20 }],
        })
        .expect(201);
      expect(await ctx.stockOf(3)).toEqual({ balance: 50, available: 30 });
    });

    it('accepts a past receivedAt and a date-only value for today', async () => {
      const past = await ctx
        .as('officer')
        .post('/stock-receipts', {
          materialId: 2,
          quantity: 5,
          receivedAt: '2026-12-01T09:00:00+07:00',
        })
        .expect(201);
      expect(past.body.receivedAt).toBe('2026-12-01T09:00:00+07:00');
      expect(past.body.note).toBeNull();
      await ctx
        .as('officer')
        .post('/stock-receipts', { materialId: 2, quantity: 1, receivedAt: daysFromNow(0) })
        .expect(201);
      expect(await ctx.stockOf(2)).toEqual({ balance: 26, available: 26 });
    });

    it.each([
      ['future date', { materialId: 3, quantity: 1, receivedAt: daysFromNow(1) }, 'receivedAt'],
      [
        'future datetime',
        { materialId: 3, quantity: 1, receivedAt: new Date(Date.now() + 3_600_000).toISOString() },
        'receivedAt',
      ],
      ['garbage date', { materialId: 3, quantity: 1, receivedAt: 'tomorrow' }, 'receivedAt'],
      ['quantity 0', { materialId: 3, quantity: 0 }, 'quantity'],
      ['quantity 2.5', { materialId: 3, quantity: 2.5 }, 'quantity'],
      ['unknown material', { materialId: 999, quantity: 1 }, 'materialId'],
      ['missing materialId', { quantity: 1 }, 'materialId'],
    ])('400: %s', async (_name, body, field) => {
      const res = await ctx.as('officer').post('/stock-receipts', body).expect(400);
      expectError(res.body, 'VALIDATION_ERROR');
      expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual([field]);
    });

    it('future date message', async () => {
      const res = await ctx
        .as('officer')
        .post('/stock-receipts', { materialId: 3, quantity: 1, receivedAt: daysFromNow(1) })
        .expect(400);
      expect(res.body.error.details[0].message).toBe('วันที่รับเข้าต้องไม่เป็นวันในอนาคต');
    });

    it('GET /stock-receipts — newest receivedAt first, materialId filter, pagination', async () => {
      const all = await ctx.as('officer').get('/stock-receipts').expect(200);
      expect(all.body.total).toBe(4);
      const times = all.body.items.map((r: { receivedAt: string }) => Date.parse(r.receivedAt));
      expect(times).toEqual([...times].sort((a: number, b: number) => b - a));
      const pp001 = await ctx.as('officer').get('/stock-receipts?materialId=3').expect(200);
      expect(
        pp001.body.items.map((r: { quantity: number; receivedAt: string }) => [
          r.quantity,
          r.receivedAt,
        ]),
      ).toEqual([
        [50, expect.stringMatching(BANGKOK_ISO)],
        [10, '2026-09-15T10:00:00+07:00'],
      ]);
      const page = await ctx.as('officer').get('/stock-receipts?pageSize=1&page=2').expect(200);
      expect(page.body).toMatchObject({ total: 4, page: 2, pageSize: 1 });
      expect(page.body.items).toHaveLength(1);
    });

    it('uses the first purchase as opening stock and counts both receipts once', async () => {
      const officer = ctx.as('officer');
      const material = await officer
        .post('/materials', { code: 'QA-OPENING', name: 'วัสดุทดสอบยอดตั้งต้น', categoryId: 1, unit: 'ชิ้น' })
        .expect(201);
      const materialId: number = material.body.id;
      const receivedAt = daysFromNow(-1);
      expect(material.body.openingQuantity).toBe(0);
      await officer.post('/stock-receipts', { materialId, quantity: 12, receivedAt }).expect(201);
      await officer.post('/stock-receipts', { materialId, quantity: 5, receivedAt }).expect(201);

      const list = await officer.get('/materials?q=QA-OPENING').expect(200);
      expect(list.body.items[0]).toMatchObject({ openingQuantity: 12, balance: 17, available: 17 });
      const history = await officer.get(`/stock-receipts?materialId=${materialId}`).expect(200);
      expect(history.body.items.map((receipt: { quantity: number }) => receipt.quantity)).toEqual([5, 12]);

      const [year, month] = receivedAt.split('-').map(Number);
      const report = await officer.get(`/reports/monthly?year=${year}&month=${month}`).expect(200);
      expect(report.body.summary.find((row: { materialId: number }) => row.materialId === materialId))
        .toMatchObject({ received: 17, closing: 17 });
    });
  });

  it('tracks both funds under one material and accepts only a split backed by stock', async () => {
    const officer = ctx.as('officer');
    const fields = { code: 'QA-FUNDS', name: 'วัสดุทดสอบแหล่งเงิน', categoryId: 1, unit: 'ชิ้น', unitPrice: 10 };
    const { body: first } = await officer.post('/materials', {
      ...fields, receiveQuantity: 3, receiveFundSource: 'STATE_BUDGET',
    }).expect(201);
    const { body: second } = await officer.post('/materials', {
      ...fields, receiveQuantity: 5, receiveFundSource: 'REVENUE',
    }).expect(201);
    const materialId: number = first.id;
    expect(second).toMatchObject({ id: materialId, balance: 8, fundBalances: { STATE_BUDGET: 3, REVENUE: 5 } });
    const history = await officer.get(`/stock-receipts?materialId=${materialId}`).expect(200);
    expect(history.body.items).toMatchObject([
      { fundSource: 'REVENUE', quantity: 5, isMonthlyOpening: false },
      { fundSource: 'STATE_BUDGET', quantity: 3, isMonthlyOpening: true },
    ]);

    const { body: requisition } = await ctx.as('requester1').createRequisition({
      type: 'ROOM_ACTIVITY', roomId: 1, items: [{ materialId, requestedQty: 6 }],
    }).expect(201);
    const url = `/requisitions/${requisition.id}/acknowledge`;
    const items = [{ materialId, issuedQty: 6 }];
    const insufficient = await officer.post(url, { fundSource: 'STATE_BUDGET', items }).expect(400);
    expectError(insufficient.body, 'VALIDATION_ERROR');
    expect(insufficient.body.error.details).toMatchObject([{ field: 'items[0].stateBudgetQty' }]);
    const before = await officer.get(`/requisitions/${requisition.id}`).expect(200);
    expect(before.body.status).toBe('PENDING');
    const issued = await officer.post(url, { items: [{ ...items[0], stateBudgetQty: 2 }] }).expect(200);
    expect(issued.body).toMatchObject({
      status: 'ACKNOWLEDGED', fundSource: null, items: [{ issuedQty: 6, stateBudgetIssuedQty: 2 }],
    });
    const list = await officer.get('/materials?q=QA-FUNDS').expect(200);
    expect(list.body.items).toMatchObject([{ id: materialId, balance: 2, fundBalances: { STATE_BUDGET: 1, REVENUE: 1 } }]);

    const [year, month] = daysFromNow(0).split('-').map(Number);
    const report = await officer.get(`/reports/monthly?year=${year}&month=${month}`).expect(200);
    expect(report.body.summary.find((row: { materialId: number }) => row.materialId === materialId))
      .toMatchObject({ carriedOver: 3, received: 5, issued: 6, closing: 2 });
  });

  describe('POST /purchase-requests/{id}/cancel (BR-16)', () => {
    const create = async () =>
      (
        await ctx
          .as('requester1')
          .post('/purchase-requests', {
            ...USE,
            materialName: 'แฟ้มเอกสาร',
            unit: 'อัน',
            quantity: 3,
            reason: 'ใช้เก็บเอกสารรายวิชา',
            neededDate: daysFromNow(7),
          })
          .expect(201)
      ).body.id as number;

    it('owner cancels a PENDING request; officers still see it but cannot act on it', async () => {
      const id = await create();
      const res = await ctx.as('requester1').post(`/purchase-requests/${id}/cancel`).expect(200);
      expect(res.body).toMatchObject({
        id,
        status: 'CANCELLED',
        cancelledAt: expect.stringMatching(BANGKOK_ISO),
        completionShortages: [],
      });
      const again = await ctx.as('requester1').post(`/purchase-requests/${id}/cancel`).expect(409);
      expect(again.body).toEqual({
        error: { code: 'INVALID_STATUS_TRANSITION', message: 'คำขอจัดซื้อเพิ่มนี้ถูกยกเลิกไปแล้ว' },
      });

      const list = await ctx.as('officer').get('/purchase-requests?status=CANCELLED').expect(200);
      expect(list.body.items.map((p: { id: number }) => p.id)).toEqual([id]);
      const all = await ctx.as('officer').get('/purchase-requests').expect(200);
      expect(all.body.items.at(-1)).toMatchObject({ id, status: 'CANCELLED' });

      const start = await ctx
        .as('officer')
        .patch(`/purchase-requests/${id}/status`, { status: 'IN_PROGRESS' })
        .expect(409);
      expect(start.body.error.message).toBe(
        'ไม่สามารถดำเนินการได้ เนื่องจากผู้เบิกยกเลิกคำขอจัดซื้อเพิ่มนี้แล้ว',
      );
    });

    it('409 once the officer has started; 404 for someone else or an unknown id; 403 for officers', async () => {
      const id = await create();
      expectError(
        (await ctx.as('requester2').post(`/purchase-requests/${id}/cancel`).expect(404)).body,
        'NOT_FOUND',
      );
      expectError(
        (await ctx.as('requester1').post('/purchase-requests/999/cancel').expect(404)).body,
        'NOT_FOUND',
      );
      await ctx.as('officer').post(`/purchase-requests/${id}/cancel`).expect(403);

      await ctx
        .as('officer')
        .patch(`/purchase-requests/${id}/status`, { status: 'IN_PROGRESS' })
        .expect(200);
      const res = await ctx.as('requester1').post(`/purchase-requests/${id}/cancel`).expect(409);
      expect(res.body.error).toEqual({
        code: 'INVALID_STATUS_TRANSITION',
        message: 'ไม่สามารถยกเลิกได้ เนื่องจากเจ้าหน้าที่พัสดุเริ่มดำเนินการคำขอนี้แล้ว',
      });
      expect((await ctx.as('requester1').get(`/purchase-requests/${id}`)).body.status).toBe(
        'IN_PROGRESS',
      );
    });
  });
});
