import { bangkokDateString } from '../src/common/time/bangkok';
import { AccountKey, createTestContext, expectError, TestContext } from './helpers';

const PEN = 5;
const USB = 10;

describe('Receipt confirmation and supply reviews (e2e)', () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await createTestContext();
  });
  afterEach(() => ctx.close());

  /** requester1 asks for pen x2 + usb x1; the officer issues `issued` (default: everything). */
  const acknowledged = async (extra: object = {}, issued = { [PEN]: 2, [USB]: 1 }) => {
    const created = await ctx
      .as('requester1')
      .createRequisition({
        type: 'OFFICIAL',
        items: [
          { materialId: PEN, requestedQty: 2 },
          { materialId: USB, requestedQty: 1 },
        ],
        ...extra,
      })
      .expect(201);
    const id: number = created.body.id;
    await ctx
      .as('officer')
      .post(`/requisitions/${id}/acknowledge`, {
        fundSource: 'REVENUE',
        items: Object.entries(issued).map(([m, issuedQty]) => ({ materialId: Number(m), issuedQty })),
      })
      .expect(200);
    return id;
  };
  const prepared = async (...args: Parameters<typeof acknowledged>) => {
    const id = await acknowledged(...args);
    await ctx.as('officer').post(`/requisitions/${id}/prepare`).expect(200);
    return id;
  };
  const received = async (...args: Parameters<typeof acknowledged>) => {
    const id = await prepared(...args);
    await confirm('officer', id).expect(200);
    await confirm('requester1', id).expect(200);
    return id;
  };
  const confirm = (who: AccountKey, id: number) =>
    ctx.as(who).post(`/requisitions/${id}/confirm-receipt`);
  const review = (who: AccountKey, materialId: number, body: object) =>
    ctx.as(who).put(`/supply-reviews/materials/${materialId}/mine`, body);
  const notes = async (who: AccountKey, refId: number, type: string) =>
    (
      (await ctx.as(who).get('/notifications').expect(200)).body.items as {
        type: string;
        refId: number;
        message: string;
      }[]
    ).filter((n) => n.refId === refId && n.type === type);

  describe('confirm-receipt (BR-R1)', () => {
    it.each([
      ['officer', 'requester1', 'RECEIPT_CONFIRMED_BY_OFFICER'],
      ['requester1', 'officer', 'RECEIPT_CONFIRMED_BY_REQUESTER'],
    ] as const)('%s first: tells %s, RECEIVED only after both', async (first, second, type) => {
      const id = await prepared();
      const before = await ctx.stockOf(PEN);

      const one = await confirm(first, id).expect(200);
      expect(one.body.status).toBe('PREPARED');
      expect(one.body.receipt).toMatchObject({
        officerConfirmedAt: first === 'officer' ? expect.any(String) : null,
        officerConfirmedBy: first === 'officer' ? { id: 3, name: 'คุณมานี มีของ' } : null,
        requesterConfirmedAt: first === 'officer' ? null : expect.any(String),
        receivedAt: null,
      });
      expect(await notes(second, id, type)).toHaveLength(1);
      expect(await notes('requester1', id, 'SUPPLY_REVIEW_REMINDER')).toHaveLength(0);
      expectError((await confirm(first, id).expect(409)).body, 'INVALID_STATUS_TRANSITION');

      const two = await confirm(second, id).expect(200);
      expect(two.body.status).toBe('RECEIVED');
      expect(two.body.receipt.receivedAt).toEqual(expect.any(String));
      expect(await notes('requester1', id, 'SUPPLY_REVIEW_REMINDER')).toHaveLength(1);
      expectError((await confirm(second, id).expect(409)).body, 'INVALID_STATUS_TRANSITION');
      // stock left the store at acknowledgement, not at receipt
      expect(await ctx.stockOf(PEN)).toEqual(before);
    });

    it('both sides at the same moment: one RECEIVED, one reminder', async () => {
      for (let round = 0; round < 5; round++) {
        const id = await prepared();
        const results = await Promise.all([confirm('officer', id), confirm('requester1', id)]);
        expect(results.map((r) => r.status)).toEqual([200, 200]);
        const r = await ctx.prisma.requisition.findUniqueOrThrow({ where: { id } });
        expect(r.status).toBe('RECEIVED');
        expect(
          await ctx.prisma.notification.count({
            where: { refId: id, type: 'SUPPLY_REVIEW_REMINDER' },
          }),
        ).toBe(1);
      }
    });

    it('a double click by one side counts once', async () => {
      const id = await prepared();
      const results = await Promise.all([confirm('requester1', id), confirm('requester1', id)]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await notes('officer', id, 'RECEIPT_CONFIRMED_BY_REQUESTER')).toHaveLength(1);
    });

    it('needs PREPARED + PICKUP and the owner', async () => {
      const early = await acknowledged();
      expectError((await confirm('officer', early).expect(409)).body, 'INVALID_STATUS_TRANSITION');
      const id = await prepared();
      await confirm('requester2', id).expect(404);
      await confirm('courier1', id).expect(403);
      await confirm('head', id).expect(403);
      await confirm('officer', 99999).expect(404);

      const delivery = await prepared({
        fulfillmentMethod: 'DELIVERY',
        delivery: {
          roomId: 1,
          date: bangkokDateString(new Date()),
          slot: 'ANY',
          handoverMethod: 'HAND_OVER',
        },
      });
      const res = await confirm('officer', delivery).expect(409);
      expect(res.body.error.message).toContain('ให้จัดส่ง');
      const detail = await ctx.as('officer').get(`/requisitions/${delivery}`).expect(200);
      expect(detail.body.receipt).toBeNull();
    });

    it('awaitingReceipt lists prepared pickups only; status=PREPARED keeps RECEIVED', async () => {
      const done = await received();
      const half = await prepared();
      await confirm('officer', half).expect(200);
      const ids = async (qs: string) =>
        (
          (await ctx.as('officer').get(`/requisitions?pageSize=100&${qs}`).expect(200)).body
            .items as { id: number }[]
        ).map((r) => r.id);

      const waiting = await ctx
        .as('officer')
        .get('/requisitions?pageSize=100&status=PREPARED&awaitingReceipt=true')
        .expect(200);
      expect(waiting.body.items).toContainEqual(
        expect.objectContaining({
          id: half,
          officerConfirmedReceipt: true,
          requesterConfirmedReceipt: false,
        }),
      );
      expect(await ids('status=PREPARED&awaitingReceipt=true')).not.toContain(done);
      expect(await ids('status=PREPARED')).toEqual(expect.arrayContaining([done, half]));
      expect(await ids('status=RECEIVED')).toEqual([done]);
    });

    it('RECEIVED keeps the PDF revision and still counts in the monthly report', async () => {
      const png = { filename: 's.png', contentType: 'image/png' };
      const sharp = (await import('sharp')).default;
      const image = await sharp({ create: { width: 90, height: 30, channels: 3, background: '#223' } })
        .png()
        .toBuffer();
      const auth = { Authorization: `Bearer ${ctx.tokens.officer}` };
      for (const role of ['approver', 'officer']) {
        await ctx
          .http()
          .put(`/api/v1/requisition-signatures/${role}`)
          .set(auth)
          .field('name', 'ผู้ลงนาม')
          .attach('signature', image, png);
      }
      const now = bangkokDateString(new Date()).split('-').map(Number);
      const report = async () =>
        (await ctx.as('officer').get(`/reports/monthly?year=${now[0]}&month=${now[1]}`).expect(200))
          .body;
      const id = await prepared();
      const pdfBefore = await ctx.as('officer').get(`/requisitions/${id}/pdf`);
      const reportBefore = await report();
      await confirm('officer', id).expect(200);
      await confirm('requester1', id).expect(200);
      const pdfAfter = await ctx.as('officer').get(`/requisitions/${id}/pdf`);
      expect(pdfAfter.status).toBe(pdfBefore.status);
      expect(pdfBefore.status).toBe(200);
      expect(pdfAfter.headers['x-document-revision']).toBe(pdfBefore.headers['x-document-revision']);
      expect(await report()).toEqual(reportBefore);
    });
  });

  describe('reviews (BR-R3 to BR-R6)', () => {
    it('creates one review per material and edits it afterwards', async () => {
      await received();
      const created = await review('requester1', PEN, { rating: 4, comment: ' เขียนลื่น ' }).expect(200);
      expect(created.body).toMatchObject({ materialId: PEN, rating: 4, comment: 'เขียนลื่น' });
      const edited = await review('requester1', PEN, { rating: 2 }).expect(200);
      expect(edited.body).toMatchObject({ rating: 2, comment: null, createdAt: created.body.createdAt });
      const mine = await ctx.as('requester1').get('/supply-reviews/mine').expect(200);
      expect(mine.body).toHaveLength(1);
    });

    it('a double click creates one review', async () => {
      await received();
      const res = await Promise.all([
        review('requester1', PEN, { rating: 5 }),
        review('requester1', PEN, { rating: 5 }),
      ]);
      expect(res.map((r) => r.status)).toEqual([200, 200]);
      expect(await ctx.prisma.supplyReview.count()).toBe(1);
    });

    it('only materials the requester really received', async () => {
      const id = await prepared({}, { [PEN]: 2, [USB]: 0 });
      expectError((await review('requester1', PEN, { rating: 5 }).expect(409)).body, 'INVALID_STATUS_TRANSITION');
      await confirm('officer', id).expect(200);
      await review('requester1', PEN, { rating: 5 }).expect(409);
      await confirm('requester1', id).expect(200);
      await review('requester1', PEN, { rating: 5 }).expect(200);
      await review('requester1', USB, { rating: 5 }).expect(409); // issued 0
      await review('requester2', PEN, { rating: 5 }).expect(409); // someone else's requisition
      await review('requester1', 99999, { rating: 5 }).expect(404);
      expectError((await review('requester1', PEN, { rating: 6 }).expect(400)).body, 'VALIDATION_ERROR');
    });

    it('a delivered requisition can be reviewed at once and reminds once', async () => {
      const id = await prepared({
        fulfillmentMethod: 'DELIVERY',
        delivery: {
          roomId: 1,
          date: bangkokDateString(new Date()),
          slot: 'ANY',
          handoverMethod: 'HAND_OVER',
        },
      });
      await ctx.as('courier1').put('/couriers/me/availability', { available: true }).expect(200);
      for (const step of ['accept', 'start', 'deliver']) {
        await ctx.as('courier1').post(`/deliveries/${id}/${step}`).expect(200);
      }
      expect(await notes('requester1', id, 'SUPPLY_REVIEW_REMINDER')).toHaveLength(1);
      await review('requester1', PEN, { rating: 3 }).expect(200);
    });

    it('reminds only about materials not reviewed before', async () => {
      await received();
      await review('requester1', PEN, { rating: 5 }).expect(200);
      const second = await received();
      const [reminder] = await notes('requester1', second, 'SUPPLY_REVIEW_REMINDER');
      expect(reminder.message).toContain('1 รายการ');
      await review('requester1', USB, { rating: 5 }).expect(200);
      const third = await received();
      expect(await notes('requester1', third, 'SUPPLY_REVIEW_REMINDER')).toHaveLength(0);
    });

    it('officers see the requester\'s own reviews on a requisition, once it is received', async () => {
      const id = await prepared({}, { [PEN]: 2, [USB]: 0 });
      const list = async (who: AccountKey = 'officer', requisitionId = id) =>
        ctx.as(who).get(`/supply-reviews/requisitions/${requisitionId}`);
      await ctx.prisma.supplyReview.createMany({
        data: [
          { reviewerId: 1, materialId: PEN, rating: 4 },
          { reviewerId: 1, materialId: USB, rating: 1 }, // issued 0 here
          { reviewerId: 2, materialId: PEN, rating: 2 }, // someone else
        ],
      });
      expect((await list()).body).toEqual([]);
      await confirm('officer', id).expect(200);
      await confirm('requester1', id).expect(200);
      expect((await list()).body).toEqual([expect.objectContaining({ materialId: PEN, rating: 4 })]);
      expect((await list('officer', 99999)).status).toBe(404);
      for (const who of ['requester1', 'courier1', 'head'] as const) {
        expect((await list(who)).status).toBe(403);
      }
    });

    it('officers see averages and names; nobody else can read reviews', async () => {
      await received();
      await review('requester1', PEN, { rating: 5, comment: 'ดีมาก' }).expect(200);
      await ctx.prisma.supplyReview.create({ data: { reviewerId: 2, materialId: PEN, rating: 2 } });

      const summary = await ctx.as('officer').get('/supply-reviews/summary').expect(200);
      expect(summary.body).toEqual([{ materialId: PEN, averageRating: 3.5, reviewCount: 2 }]);
      const list = await ctx.as('officer').get(`/supply-reviews/materials/${PEN}`).expect(200);
      expect(list.body.total).toBe(2);
      expect(list.body.items).toContainEqual(
        expect.objectContaining({ rating: 5, comment: 'ดีมาก', reviewer: { id: 1, name: 'อ.สมชาย ใจดี' } }),
      );
      await ctx.as('officer').get('/supply-reviews/materials/99999').expect(404);

      for (const who of ['requester1', 'requester2', 'courier1', 'head'] as const) {
        await ctx.as(who).get('/supply-reviews/summary').expect(403);
        await ctx.as(who).get(`/supply-reviews/materials/${PEN}`).expect(403);
      }
      for (const who of ['officer', 'courier1', 'head'] as const) {
        await ctx.as(who).get('/supply-reviews/mine').expect(403);
        await review(who, PEN, { rating: 1 }).expect(403);
      }
      const other = await ctx.as('requester2').get('/supply-reviews/mine').expect(200);
      expect(other.body).toEqual([expect.objectContaining({ rating: 2 })]);
      const materials = await ctx.as('requester2').get('/materials?pageSize=100').expect(200);
      expect(JSON.stringify(materials.body)).not.toMatch(/rating|review/i);
    });
  });
});
