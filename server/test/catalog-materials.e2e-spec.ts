import { createTestContext, expectError, SEED_STOCK, TestContext } from './helpers';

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
      'SC2-401 (ห้องปฏิบัติการคอมพิวเตอร์)',
      'ห้องประชุมภาควิชา',
    ]);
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
          balance: 30,
          available: 28,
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
});
