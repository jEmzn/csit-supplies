import { bangkokDateString } from '../src/common/time/bangkok';
import { BANGKOK_ISO, createTestContext, expectError, TestContext } from './helpers';

interface N {
  id: number;
  type: string;
  message: string;
  refType: string;
  refId: number;
  isRead: boolean;
  createdAt: string;
}

describe('Notifications (e2e) — all 7 types', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestContext();
  });
  afterAll(() => ctx.close());

  const list = async (who: 'requester1' | 'requester2' | 'officer', q = '') =>
    (await ctx.as(who).get(`/notifications${q}`).expect(200)).body as {
      items: N[];
      unreadCount: number;
      unreadByRefType: Record<N['refType'], number>;
    };
  const latest = async (who: 'requester1' | 'requester2' | 'officer') => (await list(who)).items[0];

  it('seeded notifications (04 §4.6)', async () => {
    const officer = await list('officer');
    expect(officer.unreadCount).toBe(2);
    expect(officer.unreadByRefType).toEqual({ REQUISITION: 1, PURCHASE_REQUEST: 1, REDEMPTION: 0 });
    expect(officer.items).toEqual([
      {
        id: 1,
        type: 'NEW_REQUISITION',
        message: 'ใบเบิกวัสดุใหม่ REQ-202612-0001 จาก อ.สมหญิง รักเรียน: ปากกาไวท์บอร์ด สีน้ำเงิน 2 ด้าม',
        refType: 'REQUISITION',
        refId: 6,
        isRead: false,
        createdAt: '2026-12-02T09:15:00+07:00',
      },
      {
        id: 2,
        type: 'NEW_PURCHASE_REQUEST',
        message: 'คำขอจัดซื้อเพิ่มใหม่จาก อ.สมชาย ใจดี: กระดาษ A4 80 แกรม 20 รีม',
        refType: 'PURCHASE_REQUEST',
        refId: 2,
        isRead: false,
        createdAt: '2026-12-01T10:00:00+07:00',
      },
    ]);
    const r2 = await list('requester2');
    expect(r2.unreadCount).toBe(0);
    expect(r2.items[0]).toMatchObject({ type: 'PURCHASE_REQUEST_DONE', refId: 1, isRead: true });
    expect((await list('requester1')).items).toEqual([]);
  });

  it('NEW_REQUISITION -> every officer, message per FR-12', async () => {
    const res = await ctx
      .as('requester1')
      .createRequisition({
        type: 'ROOM_ACTIVITY',
        roomId: 1,
        items: [
          { materialId: 1, requestedQty: 2 },
          { materialId: 4, requestedQty: 1 },
        ],
      })
      .expect(201);
    const n = await latest('officer');
    expect(n).toEqual({
      id: expect.any(Number),
      type: 'NEW_REQUISITION',
      message: `ใบเบิกวัสดุใหม่ ${res.body.number} จาก อ.สมชาย ใจดี: ปากกาไวท์บอร์ด สีน้ำเงิน 2 ด้าม, แปรงลบกระดานไวท์บอร์ด 1 อัน`,
      refType: 'REQUISITION',
      refId: res.body.id,
      isRead: false,
      createdAt: expect.stringMatching(BANGKOK_ISO),
    });
    expect((await list('officer')).unreadCount).toBe(3);
  });

  it('REQUISITION_CANCELLED -> every officer', async () => {
    const created = await ctx
      .as('requester2')
      .createRequisition({
        type: 'OFFICIAL',
        items: [{ materialId: 9, requestedQty: 1 }],
      })
      .expect(201);
    await ctx.as('requester2').post(`/requisitions/${created.body.id}/cancel`).expect(200);
    expect(await latest('officer')).toMatchObject({
      type: 'REQUISITION_CANCELLED',
      message: `อ.สมหญิง รักเรียน ยกเลิกใบเบิกวัสดุ ${created.body.number}`,
      refType: 'REQUISITION',
      refId: created.body.id,
    });
  });

  it('REQUISITION_ACKNOWLEDGED -> requester (owner)', async () => {
    await ctx
      .as('officer')
      .post('/requisitions/6/acknowledge', {
        fundSource: 'STATE_BUDGET',
        items: [{ materialId: 1, issuedQty: 2 }],
      })
      .expect(200);
    expect(await latest('requester2')).toMatchObject({
      type: 'REQUISITION_ACKNOWLEDGED',
      message: 'เจ้าหน้าที่พัสดุรับทราบใบเบิก REQ-202612-0001 แล้ว กำลังจัดเตรียมวัสดุ',
      refType: 'REQUISITION',
      refId: 6,
      isRead: false,
    });
  });

  it('REQUISITION_PREPARED -> requester (owner)', async () => {
    await ctx.as('officer').post('/requisitions/6/prepare').expect(200);
    expect(await latest('requester2')).toMatchObject({
      type: 'REQUISITION_PREPARED',
      message: 'ใบเบิกวัสดุ REQ-202612-0001 จัดเตรียมเสร็จสิ้น สามารถมารับวัสดุได้',
      refType: 'REQUISITION',
      refId: 6,
    });
  });

  it('NEW_PURCHASE_REQUEST -> every officer', async () => {
    const pr = await ctx
      .as('requester1')
      .post('/purchase-requests', {
        materialName: 'ปากกาเลเซอร์พรีเซนต์',
        unit: 'อัน',
        quantity: 2,
        reason: 'ใช้สอน',
        neededDate: '2099-01-05',
        requisitionType: 'OFFICIAL',
      })
      .expect(201);
    expect(await latest('officer')).toMatchObject({
      type: 'NEW_PURCHASE_REQUEST',
      message: 'คำขอจัดซื้อเพิ่มใหม่จาก อ.สมชาย ใจดี: ปากกาเลเซอร์พรีเซนต์ 2 อัน',
      refType: 'PURCHASE_REQUEST',
      refId: pr.body.id,
    });
  });

  it('PURCHASE_REQUEST_DONE + REQUISITION_AUTO_CREATED -> requester (owner)', async () => {
    await ctx
      .as('officer')
      .patch('/purchase-requests/2/status', { status: 'IN_PROGRESS' })
      .expect(200);
    // DONE needs the 20 reams in stock first (the officer records the receipt)
    await ctx
      .as('officer')
      .post('/stock-receipts', {
        materialId: 3,
        quantity: 20,
        receivedAt: bangkokDateString(new Date()),
      })
      .expect(201);
    const done = await ctx
      .as('officer')
      .patch('/purchase-requests/2/status', { status: 'DONE' })
      .expect(200);
    const [auto, purchaseDone] = (await list('requester1')).items;
    expect(purchaseDone).toMatchObject({
      type: 'PURCHASE_REQUEST_DONE',
      message: 'คำขอจัดซื้อเพิ่ม กระดาษ A4 80 แกรม 20 รีม ดำเนินการเสร็จสิ้นแล้ว',
      refType: 'PURCHASE_REQUEST',
      refId: 2,
    });
    expect(auto).toMatchObject({
      type: 'REQUISITION_AUTO_CREATED',
      message: `ระบบสร้างใบเบิกวัสดุ ${done.body.requisition.number} ให้แล้วจากคำขอจัดซื้อเพิ่ม PR-0002 รอเจ้าหน้าที่พัสดุรับทราบ`,
      refType: 'REQUISITION',
      refId: done.body.requisition.id,
    });
    expect(await latest('officer')).toMatchObject({
      type: 'NEW_REQUISITION',
      refId: done.body.requisition.id,
    });
  });

  it('each user only sees their own notifications (BR-9)', async () => {
    const types = (await list('requester1')).items.map((n) => n.type);
    expect(types).toEqual(['REQUISITION_AUTO_CREATED', 'PURCHASE_REQUEST_DONE']);
    const officerTypes = new Set((await list('officer')).items.map((n) => n.type));
    expect(officerTypes).toEqual(
      new Set(['NEW_REQUISITION', 'REQUISITION_CANCELLED', 'NEW_PURCHASE_REQUEST']),
    );
  });

  it('?unread=true filters; POST /{id}/read -> 204 and decrements unreadCount; idempotent', async () => {
    const before = await list('officer', '?unread=true');
    expect(before.items.every((n) => !n.isRead)).toBe(true);
    expect(before.items).toHaveLength(before.unreadCount);

    const target = before.items[0];
    const res = await ctx.as('officer').post(`/notifications/${target.id}/read`).expect(204);
    expect(res.text).toBe('');
    await ctx.as('officer').post(`/notifications/${target.id}/read`).expect(204);

    const after = await list('officer', '?unread=true');
    expect(after.unreadCount).toBe(before.unreadCount - 1);
    expect(after.unreadByRefType[target.refType]).toBe(before.unreadByRefType[target.refType] - 1);
    expect(after.items.find((n) => n.id === target.id)).toBeUndefined();
    expect((await list('officer')).items.find((n) => n.id === target.id)?.isRead).toBe(true);
  });

  it("marking someone else's notification -> 404; bad query -> 400", async () => {
    const officerN = (await list('officer')).items[0];
    expectError(
      (await ctx.as('requester1').post(`/notifications/${officerN.id}/read`).expect(404)).body,
      'NOT_FOUND',
    );
    expectError(
      (await ctx.as('requester1').post('/notifications/99999/read').expect(404)).body,
      'NOT_FOUND',
    );
    expectError(
      (await ctx.as('requester1').get('/notifications?unread=maybe').expect(400)).body,
      'VALIDATION_ERROR',
    );
  });

  it('returns at most the latest 20, newest first, while unreadCount counts all', async () => {
    await ctx.prisma.notification.createMany({
      data: Array.from({ length: 25 }, (_, i) => ({
        userId: 1,
        type: 'REQUISITION_PREPARED' as const,
        refType: 'REQUISITION' as const,
        refId: 1,
        message: `bulk ${i}`,
        createdAt: new Date(Date.now() + i * 1000),
      })),
    });
    const res = await list('requester1');
    expect(res.items).toHaveLength(20);
    expect(res.items[0].message).toBe('bulk 24');
    expect(res.unreadCount).toBe(27); // 25 bulk + PURCHASE_REQUEST_DONE + REQUISITION_AUTO_CREATED
    expect(res.unreadByRefType).toEqual({ REQUISITION: 26, PURCHASE_REQUEST: 1, REDEMPTION: 0 });
  });
});
