import sharp from 'sharp';
import { API, createTestContext, expectError, SEED_STOCK, TestContext } from './helpers';

describe('Categories, rooms, materials (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestContext();
  });
  afterAll(() => ctx.close());

  it('GET /categories', async () => {
    const res = await ctx.as('requester1').get('/categories').expect(200);
    expect(res.body).toEqual([
      { id: 1, name: 'เครื่องเขียน' },
      { id: 2, name: 'กระดาษ' },
      { id: 3, name: 'อุปกรณ์คอมพิวเตอร์และไฟฟ้า' },
      { id: 4, name: 'วัสดุงานบ้านงานครัว' },
    ]);
  });

  it('GET /rooms sorted by name', async () => {
    const res = await ctx.as('requester1').get('/rooms').expect(200);
    expect(res.body.map((r: { name: string }) => r.name)).toEqual([
      'SC2-201',
      'SC2-202',
      'SC2-305',
      'SC2-306',
      'SC2-401',
      'ห้องประชุมภาควิชา',
    ]);
    expect(res.body.map((r: { normalDeliveryMinutes: number }) => r.normalDeliveryMinutes))
      .toEqual([15, 18, 20, 22, 25, 30]);
  });

  it('balances and availability match 04-data-model §4.3 for all 15 materials', async () => {
    const res = await ctx.as('officer').get('/materials?pageSize=100').expect(200);
    expect(res.body.total).toBe(15);
    for (const item of res.body.items) {
      const [code, balance, available] = SEED_STOCK[item.id];
      expect({
        id: item.id,
        code: item.code,
        balance: item.balance,
        available: item.available,
      }).toEqual({
        id: item.id,
        code,
        balance,
        available,
      });
    }
  });

  it('Material shape matches the contract', async () => {
    const res = await ctx.as('requester1').get('/materials?q=ST-001').expect(200);
    expect(res.body).toEqual({
      items: [
        {
          id: 1,
          code: 'ST-001',
          name: 'ปากกาไวท์บอร์ด สีน้ำเงิน',
          categoryId: 1,
          categoryName: 'เครื่องเขียน',
          imageUrl: expect.stringMatching(
            /^http:\/\/127\.0\.0\.1:\d+\/static\/materials\/ST-001\.jpg$/,
          ),
          model: 'Pilot WBMK-M',
          unit: 'ด้าม',
          openingQuantity: 40,
          balance: 30,
          available: 28,
          fundBalances: { STATE_BUDGET: 30, REVENUE: 0 },
          reorderPoint: 5,
          lowStock: false,
          unitPrice: 25,
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });
  });

  it('q searches name or code, contains, case-insensitive', async () => {
    const byName = await ctx
      .as('requester1')
      .get(`/materials?q=${encodeURIComponent('ปากกา')}`)
      .expect(200);
    expect(byName.body.items.map((m: { code: string }) => m.code).sort()).toEqual([
      'ST-001',
      'ST-002',
      'ST-005',
    ]);
    const byCode = await ctx.as('requester1').get('/materials?q=it-00').expect(200);
    expect(byCode.body.total).toBe(4);
    const latin = await ctx.as('requester1').get('/materials?q=aaa').expect(200);
    expect(latin.body.items.map((m: { code: string }) => m.code)).toEqual(['IT-002']);
  });

  it('categoryId filters; out-of-stock materials are still returned', async () => {
    const res = await ctx.as('requester1').get('/materials?categoryId=2').expect(200);
    expect(res.body.items.map((m: { code: string }) => m.code)).toEqual([
      'PP-002',
      'PP-001',
      'PP-003',
      'PP-004',
    ]);
    expect(res.body.items.find((m: { code: string }) => m.code === 'PP-001')).toMatchObject({
      balance: 0,
      available: 0,
    });
  });

  it('sort=name (default) is alphabetical', async () => {
    const res = await ctx.as('requester1').get('/materials?pageSize=100').expect(200);
    expect(res.body.items.slice(0, 4).map((m: { code: string }) => m.code)).toEqual([
      'PP-002',
      'PP-001',
      'CL-001',
      'PP-003',
    ]);
    expect(res.body.items.at(-1).code).toBe('IT-003'); // แฟลชไดรฟ์
  });

  it('sort=frequency: materials issued to *this* requester first (requester1)', async () => {
    const res = await ctx
      .as('requester1')
      .get('/materials?sort=frequency&pageSize=100')
      .expect(200);
    // requester1 was issued PP-001, ST-001 (req 1), IT-003 (req 3), CL-001 (req 5) once each -> ties by name
    expect(res.body.items.slice(0, 4).map((m: { code: string }) => m.code)).toEqual([
      'PP-001',
      'CL-001',
      'ST-001',
      'IT-003',
    ]);
    const r2 = await ctx.as('requester2').get('/materials?sort=frequency&pageSize=100').expect(200);
    // requester2: ST-001, PP-001 (req 4) and ST-004 (req 2); the PENDING req 6 is not counted
    expect(r2.body.items.slice(0, 3).map((m: { code: string }) => m.code)).toEqual([
      'PP-001',
      'ST-001',
      'ST-004',
    ]);
  });

  it('paginates', async () => {
    const p1 = await ctx.as('requester1').get('/materials?page=1&pageSize=6').expect(200);
    const p3 = await ctx.as('requester1').get('/materials?page=3&pageSize=6').expect(200);
    expect(p1.body).toMatchObject({ total: 15, page: 1, pageSize: 6 });
    expect(p1.body.items).toHaveLength(6);
    expect(p3.body.items).toHaveLength(3);
  });

  it.each(['pageSize=0', 'pageSize=101', 'page=abc', 'sort=popular', 'categoryId=x'])(
    'invalid query %s -> 400',
    async (q) => {
      const res = await ctx.as('requester1').get(`/materials?${q}`).expect(400);
      expectError(res.body, 'VALIDATION_ERROR');
      expect(res.body.error.details).toHaveLength(1);
    },
  );

  it('lets officers create and edit materials, then remove them without losing stock history', async () => {
    const input = {
      code: 'QA-001',
      name: 'วัสดุทดสอบ',
      categoryId: 1,
      unit: 'ชิ้น',
      imageUrl: 'https://example.com/test.png',
    };
    await ctx.as('requester1').post('/materials', input).expect(403);
    await ctx
      .as('officer')
      .post('/materials', { ...input, categoryId: 999 })
      .expect(400);
    await ctx.as('officer').post('/materials', { ...input, unitPrice: 12.345 }).expect(400);
    const created = await ctx
      .as('officer')
      .post('/materials', { ...input, openingQuantity: 6, unitPrice: 12.57 })
      .expect(201);
    const { id } = created.body;
    expect(created.body).toMatchObject({
      balance: 6,
      available: 6,
      imageUrl: input.imageUrl,
      unitPrice: 12.57,
    });
    await ctx.as('officer').post('/materials', input).expect(400);
    const { imageUrl, ...fields } = input;
    const changes = { ...fields, name: 'วัสดุที่แก้ไข', categoryId: 2 };
    await ctx.as('requester1').patch(`/materials/${id}`, changes).expect(403);
    const edited = await ctx.as('officer').patch(`/materials/${id}`, changes).expect(200);
    expect(edited.body).toMatchObject({ ...changes, imageUrl, balance: 6, unitPrice: 12.57 });
    await ctx.as('officer').post('/stock-receipts', { materialId: id, quantity: 2 }).expect(201);

    const remove = (materialId: number, who: 'officer' | 'requester1' = 'officer') =>
      ctx
        .http()
        .delete(`${API}/materials/${materialId}`)
        .set('Authorization', `Bearer ${ctx.tokens[who]}`);
    await remove(1).expect(409);
    await remove(id, 'requester1').expect(403);
    await remove(id).expect(204);
    expect((await ctx.as('officer').get('/materials?q=QA-001').expect(200)).body.items).toEqual([]);
    expect(
      (await ctx.as('requester1').get('/materials?q=QA-001&includeArchived=true').expect(200)).body
        .items,
    ).toEqual([]);
    expect(
      (await ctx.as('officer').get('/materials?q=QA-001&includeArchived=true').expect(200)).body
        .items[0],
    ).toMatchObject({ id, balance: 8 });
    expect(
      (await ctx.as('officer').get(`/stock-receipts?materialId=${id}`).expect(200)).body.total,
    ).toBe(1);
    await ctx.as('officer').post('/stock-receipts', { materialId: id, quantity: 1 }).expect(400);
    await ctx
      .as('requester1')
      .createRequisition({
        type: 'ROOM_ACTIVITY',
        roomId: 1,
        items: [{ materialId: id, requestedQty: 1 }],
      })
      .expect(400);
    await ctx.as('officer').patch(`/materials/${id}`, changes).expect(404);
  });

  it('edits the first receipt quantity and fund in place, without changing later receipts', async () => {
    const officer = ctx.as('officer');
    const fields = { code: 'QA-INITIAL', name: 'วัสดุทดสอบรับเข้าครั้งแรก', categoryId: 1, unit: 'ชิ้น' };
    const created = await officer.post('/materials', { ...fields, receiveQuantity: 18, receiveFundSource: 'REVENUE' }).expect(201);
    const { id } = created.body;
    await officer.post('/stock-receipts', { materialId: id, quantity: 6, fundSource: 'STATE_BUDGET' }).expect(201);
    const url = `/materials/${id}/initial-receipt`;
    await ctx.as('requester1').get(url).expect(403);
    await officer.get(url).expect(200, { quantity: 18, fundSource: 'REVENUE' });

    const history = await officer.get(`/stock-receipts?materialId=${id}`).expect(200);
    const changes = { ...fields, name: 'แก้ไขชื่อวัสดุ', initialReceiptQuantity: 21, initialReceiptFundSource: 'STATE_BUDGET' };
    const updated = await officer.patch(`/materials/${id}`, changes).expect(200);
    expect(updated.body).toMatchObject({ balance: 27, fundBalances: { STATE_BUDGET: 27, REVENUE: 0 } });
    await officer.get(url).expect(200, { quantity: 21, fundSource: 'STATE_BUDGET' });
    await officer.patch(`/materials/${id}`, changes).expect(200);
    const changedHistory = await officer.get(`/stock-receipts?materialId=${id}`).expect(200);
    expect(changedHistory.body.items).toEqual([
      { ...history.body.items[0], materialName: changes.name },
      { ...history.body.items[1], materialName: changes.name, quantity: 21, fundSource: 'STATE_BUDGET' },
    ]);

    const { body: request } = await ctx.as('requester1').createRequisition({
      type: 'OFFICIAL',
      items: [{ materialId: id, requestedQty: 7 }],
    }).expect(201);
    await officer.post(`/requisitions/${request.id}/acknowledge`, {
      fundSource: 'STATE_BUDGET', items: [{ materialId: id, issuedQty: 7 }],
    }).expect(200);
    const rejected = await officer.patch(`/materials/${id}`, { ...fields, initialReceiptFundSource: 'REVENUE' }).expect(400);
    expect(rejected.body.error.details).toMatchObject([{ field: 'initialReceiptFundSource' }]);
    const reduced = await officer.patch(`/materials/${id}`, { ...fields, initialReceiptQuantity: 0 }).expect(400);
    expect(reduced.body.error.details).toMatchObject([{ field: 'initialReceiptQuantity' }]);
    await officer.get(url).expect(200, { quantity: 21, fundSource: 'STATE_BUDGET' });
    const { body: list } = await officer.get('/materials?q=QA-INITIAL').expect(200);
    expect(list.items[0]).toMatchObject({ name: changes.name, balance: 20, fundBalances: { STATE_BUDGET: 20, REVENUE: 0 } });
  });

  it.each([false, true])('edits opening stock with or without a linked receipt (%s)', async (linked) => {
    const officer = ctx.as('officer');
    const fields = { code: linked ? 'QA-LINKED' : 'QA-OPEN', name: 'ทดสอบยอดตั้งต้น', categoryId: 1, unit: 'ชิ้น' };
    const { body: material } = await officer.post('/materials', { ...fields, openingQuantity: linked ? 0 : 8 }).expect(201);
    const id: number = material.id;
    if (linked) await officer.post('/stock-receipts', { materialId: id, quantity: 8 }).expect(201);
    const url = `/materials/${id}/initial-receipt`;
    await officer.get(url).expect(200, { quantity: 8, fundSource: 'STATE_BUDGET' });
    const edited = await officer.patch(`/materials/${id}`, { ...fields, initialReceiptQuantity: 11, initialReceiptFundSource: 'REVENUE' }).expect(200);
    expect(edited.body).toMatchObject({ openingQuantity: 11, balance: 11, fundBalances: { STATE_BUDGET: 0, REVENUE: 11 } });
    await officer.get(url).expect(200, { quantity: 11, fundSource: 'REVENUE' });
    if (linked) {
      const history = await officer.get(`/stock-receipts?materialId=${id}`).expect(200);
      expect(history.body.items).toMatchObject([{ quantity: 11, fundSource: 'REVENUE' }]);
      await ctx.as('requester1').createRequisition({
        type: 'OFFICIAL', items: [{ materialId: id, requestedQty: 10 }],
      }).expect(201);
      const reduced = await officer.patch(`/materials/${id}`, { ...fields, initialReceiptQuantity: 9 }).expect(400);
      expect(reduced.body.error.details).toMatchObject([{ field: 'initialReceiptQuantity', message: expect.stringContaining('จองไว้') }]);
      await officer.get(url).expect(200, { quantity: 11, fundSource: 'REVENUE' });
    } else {
      const cleared = await officer.patch(`/materials/${id}`, { ...fields, initialReceiptQuantity: 0 }).expect(200);
      expect(cleared.body).toMatchObject({ openingQuantity: 0, balance: 0 });
      await officer.get(url).expect(200, { quantity: 0, fundSource: 'REVENUE' });
    }
  });

  it('uploads material images and corrects opening stock without losing existing receipts or reservations', async () => {
    const png = await sharp({
      create: { width: 30, height: 20, channels: 3, background: '#7044bb' },
    })
      .png()
      .toBuffer();
    const replacement = await sharp({
      create: { width: 40, height: 30, channels: 3, background: '#cccccc' },
    })
      .jpeg()
      .toBuffer();
    const fields = { code: 'QA-IMAGE', name: 'วัสดุแนบรูป', categoryId: '1', unit: 'ชิ้น' };
    const auth = { Authorization: `Bearer ${ctx.tokens.officer}` };
    const created = await ctx
      .http()
      .post(`${API}/materials`)
      .set(auth)
      .field(fields)
      .field('openingQuantity', '10')
      .field('unitPrice', '15.95')
      .attach('image', png, 'material.png')
      .expect(201);
    const { id, imageUrl } = created.body;
    expect(created.body).toMatchObject({
      openingQuantity: 10,
      balance: 10,
      available: 10,
      unitPrice: 15.95,
    });
    expect(new URL(imageUrl).pathname).toBe(`${API}/materials/${id}/image`);
    const initial = await ctx
      .http()
      .get(`${API}/materials/${id}/image`)
      .expect(200)
      .expect('Content-Type', /image\/webp/);
    expect((await sharp(initial.body).metadata()).width).toBe(30);
    const opening = await ctx.prisma.openingStock.findUniqueOrThrow({ where: { materialId: id } });
    await ctx.as('officer').post('/stock-receipts', { materialId: id, quantity: 2 }).expect(201);
    await ctx
      .as('requester1')
      .createRequisition({
        type: 'ROOM_ACTIVITY',
        roomId: 1,
        items: [{ materialId: id, requestedQty: 6 }],
      })
      .expect(201);

    const updated = await ctx
      .http()
      .patch(`${API}/materials/${id}`)
      .set(auth)
      .field(fields)
      .field('openingQuantity', '5')
      .field('unitPrice', '')
      .attach('image', replacement, 'material.jpg')
      .expect(200);
    expect(updated.body).toMatchObject({
      openingQuantity: 5,
      balance: 7,
      available: 1,
      unitPrice: null,
    });
    expect(updated.body.imageUrl).not.toBe(imageUrl);
    const downloaded = await ctx.http().get(`${API}/materials/${id}/image`).expect(200);
    expect((await sharp(downloaded.body).metadata()).width).toBe(40);
    expect(await ctx.prisma.openingStock.findUnique({ where: { materialId: id } })).toMatchObject({
      quantity: 5,
      recordedAt: opening.recordedAt,
    });

    const insufficient = await ctx
      .as('officer')
      .patch(`/materials/${id}`, { ...fields, categoryId: 1, openingQuantity: 3 })
      .expect(400);
    expect(insufficient.body.error.details[0].field).toBe('openingQuantity');
    await ctx
      .http()
      .patch(`${API}/materials/${id}`)
      .set(auth)
      .field(fields)
      .attach('image', Buffer.from('not an image'), 'fake.png')
      .expect(400);
    const catalogue = await ctx.as('requester1').get(`/materials?q=${fields.code}`).expect(200);
    expect(catalogue.body.items[0]).toMatchObject({
      openingQuantity: 5,
      available: 1,
      imageUrl: expect.stringContaining(`/materials/${id}/image?v=`),
    });
  });

  it('saves a large photo and reuses a typed category with equivalent spacing and case', async () => {
    const jpeg = await sharp({ create: { width: 8000, height: 6000, channels: 3, background: '#5e4875' } })
      .jpeg()
      .toBuffer();
    const fields = { code: 'QA-TYPED-CATEGORY', name: 'วัสดุหมวดใหม่', categoryName: ' Lab   Supplies ', unit: 'ชิ้น' };
    const created = await ctx.http()
      .post(`${API}/materials`)
      .set('Authorization', `Bearer ${ctx.tokens.officer}`)
      .field(fields)
      .attach('image', jpeg, 'large.jpg')
      .expect(201);
    expect(created.body.categoryName).toBe('Lab Supplies');
    const second = await ctx.as('officer')
      .post('/materials', { ...fields, code: 'QA-TYPED-CATEGORY-2', categoryName: 'LAB supplies' })
      .expect(201);
    expect(second.body.categoryId).toBe(created.body.categoryId);

    const stored = await ctx.http().get(`${API}/materials/${created.body.id}/image`).expect(200);
    expect(await sharp(stored.body).metadata()).toMatchObject({ format: 'webp', width: 1200, height: 900 });
  });
});
