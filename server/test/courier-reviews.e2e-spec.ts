import { bangkokDate, bangkokDateString, bangkokParts } from '../src/common/time/bangkok';
import { AccountKey, createTestContext, expectError, TestContext } from './helpers';

const PEN = 5;
type Requester = 'requester1' | 'requester2';
type Courier = 'courier1' | 'courier2';

describe('Courier reviews (e2e)', () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await createTestContext();
  });
  afterEach(() => ctx.close());

  /** A delivery of one pen, taken through the real endpoints up to (and including) `until`. */
  const delivery = async (
    who: Requester = 'requester1',
    courier: Courier = 'courier1',
    until: 'accept' | 'start' | 'deliver' = 'deliver',
  ) => {
    const created = await ctx
      .as(who)
      .createRequisition({
        type: 'OFFICIAL',
        items: [{ materialId: PEN, requestedQty: 1 }],
        fulfillmentMethod: 'DELIVERY',
        delivery: {
          roomId: 1,
          date: bangkokDateString(new Date()),
          slot: 'ANY',
          handoverMethod: 'HAND_OVER',
        },
      })
      .expect(201);
    const id: number = created.body.id;
    await ctx
      .as('officer')
      .post(`/requisitions/${id}/acknowledge`, {
        fundSource: 'REVENUE',
        items: [{ materialId: PEN, issuedQty: 1 }],
      })
      .expect(200);
    await ctx.as('officer').post(`/requisitions/${id}/prepare`).expect(200);
    await ctx.as(courier).put('/couriers/me/availability', { available: true }).expect(200);
    for (const step of ['accept', 'start', 'deliver']) {
      await ctx.as(courier).post(`/deliveries/${id}/${step}`).expect(200);
      if (step === until) break;
    }
    return id;
  };
  const review = (who: AccountKey, id: number, body: object) =>
    ctx.as(who).put(`/requisitions/${id}/courier-review`, body);
  const points = async (who: Requester = 'requester1') =>
    (await ctx.as(who).get('/points/me').expect(200)).body;

  it('one review per delivery: 5 points the first time, none for an edit (BR-C1, BR-C4)', async () => {
    const id = await delivery();
    expect((await ctx.as('requester1').get(`/requisitions/${id}/courier-review`)).body).toEqual({
      review: null,
    });
    const created = await review('requester1', id, { rating: 4, comment: ' สุภาพ ' }).expect(200);
    expect(created.body).toMatchObject({
      rating: 4,
      comment: 'สุภาพ',
      isNew: true,
      pointsEarned: 5,
    });
    const edited = await review('requester1', id, { rating: 2 }).expect(200);
    expect(edited.body).toMatchObject({ rating: 2, comment: null, isNew: false, pointsEarned: 0 });
    const read = await ctx.as('requester1').get(`/requisitions/${id}/courier-review`).expect(200);
    expect(read.body.review).toMatchObject({ rating: 2, comment: null });

    expect(await points()).toMatchObject({
      balance: 5,
      courierReview: { points: 5, monthlyCap: 4, earnedThisMonth: 1 },
      pickup: { earnedToday: 0, earnedThisMonth: 0 },
    });
    const history = await ctx.as('requester1').get('/points/me/transactions').expect(200);
    expect(history.body.items).toEqual([
      expect.objectContaining({
        type: 'COURIER_REVIEW',
        amount: 5,
        requisition: { id, number: expect.any(String) },
      }),
    ]);

    // the same courier can be reviewed again for another delivery
    const second = await delivery();
    expect((await review('requester1', second, { rating: 5 }).expect(200)).body.pointsEarned).toBe(5);
  });

  it('a double click creates one review and one award', async () => {
    const id = await delivery();
    const res = await Promise.all([
      review('requester1', id, { rating: 5 }),
      review('requester1', id, { rating: 5 }),
    ]);
    expect(res.map((r) => r.status)).toEqual([200, 200]);
    expect(res.map((r) => r.body.pointsEarned).sort()).toEqual([0, 5]);
    expect(await ctx.prisma.courierReview.count()).toBe(1);
  });

  it('the monthly cap is 4 in Bangkok time; the review is still saved', async () => {
    const { year, month } = bangkokParts(new Date());
    const give = (createdAt: Date) =>
      ctx.prisma.pointTransaction.create({
        data: { userId: 1, type: 'COURIER_REVIEW', amount: 5, createdAt },
      });
    const monthStart = bangkokDate(year, month, 1);
    await give(new Date(monthStart.getTime() - 1)); // last month: does not count
    for (let i = 0; i < 3; i++) await give(monthStart);

    // two at the same moment with one place left
    const ids = [await delivery(), await delivery()];
    const res = await Promise.all(ids.map((id) => review('requester1', id, { rating: 5 })));
    expect(res.map((r) => r.status)).toEqual([200, 200]);
    expect(res.map((r) => r.body.pointsEarned).sort()).toEqual([0, 5]);
    expect(res.every((r) => r.body.isNew)).toBe(true);
    expect((await points()).courierReview.earnedThisMonth).toBe(4);
    expect(await ctx.prisma.courierReview.count()).toBe(2);
    // the cap is per requester
    const other = await delivery('requester2');
    expect((await review('requester2', other, { rating: 5 }).expect(200)).body.pointsEarned).toBe(5);
  });

  it('only the owner, only after DELIVERED (BR-C2)', async () => {
    const onTheWay = await delivery('requester1', 'courier1', 'start');
    expectError(
      (await review('requester1', onTheWay, { rating: 5 }).expect(409)).body,
      'INVALID_STATUS_TRANSITION',
    );
    await ctx.as('courier1').post(`/deliveries/${onTheWay}/deliver`).expect(200);
    await review('requester2', onTheWay, { rating: 5 }).expect(404);
    await ctx.as('requester2').get(`/requisitions/${onTheWay}/courier-review`).expect(404);
    await review('requester1', 99999, { rating: 5 }).expect(404);
    for (const who of ['officer', 'courier1', 'head'] as const) {
      await review(who, onTheWay, { rating: 5 }).expect(403);
    }
    for (const body of [{}, { rating: 0 }, { rating: 6 }, { rating: 5, comment: 'ก'.repeat(501) }]) {
      await review('requester1', onTheWay, body).expect(400);
    }
    expect(await ctx.prisma.courierReview.count()).toBe(0);
  });

  it('officers see names and averages; couriers see only their own stars and comments (BR-C3)', async () => {
    const a = await delivery('requester1', 'courier1');
    const b = await delivery('requester2', 'courier1');
    const c = await delivery('requester1', 'courier2');
    await review('requester1', a, { rating: 5, comment: 'ตรงเวลา' }).expect(200);
    await review('requester2', b, { rating: 2 }).expect(200);
    await review('requester1', c, { rating: 1, comment: 'มาช้า' }).expect(200);

    const summary = await ctx.as('officer').get('/courier-reviews/summary').expect(200);
    expect(summary.body).toEqual([
      { courierId: 4, averageRating: 3.5, reviewCount: 2 },
      { courierId: 5, averageRating: 1, reviewCount: 1 },
    ]);
    const list = await ctx.as('officer').get('/courier-reviews/couriers/4').expect(200);
    expect(list.body.total).toBe(2);
    expect(list.body.items).toContainEqual(
      expect.objectContaining({
        rating: 5,
        comment: 'ตรงเวลา',
        reviewer: { id: 1, name: 'อ.สมชาย ใจดี' },
        requisition: { id: a, number: expect.any(String) },
      }),
    );
    await ctx.as('officer').get('/courier-reviews/couriers/1').expect(404); // not a courier
    await ctx.as('officer').get(`/requisitions/${a}/courier-review`).expect(200);

    const mine = await ctx.as('courier1').get('/courier-reviews/received').expect(200);
    expect(mine.body).toEqual({
      averageRating: 3.5,
      items: [
        { rating: 2, comment: null },
        { rating: 5, comment: 'ตรงเวลา' },
      ],
      total: 2,
      page: 1,
      pageSize: expect.any(Number),
    });
    // the job itself names the requester, so it must not carry the review
    const job = await ctx.as('courier1').get(`/deliveries/${a}`).expect(200);
    expect(JSON.stringify(job.body)).not.toMatch(/rating|review|ตรงเวลา/i);
    await ctx.as('courier1').get(`/requisitions/${a}/courier-review`).expect(403);

    for (const who of ['requester1', 'courier1', 'head'] as const) {
      await ctx.as(who).get('/courier-reviews/summary').expect(403);
      await ctx.as(who).get('/courier-reviews/couriers/4').expect(403);
    }
    for (const who of ['requester1', 'officer', 'head'] as const) {
      await ctx.as(who).get('/courier-reviews/received').expect(403);
    }
  });

  it('a courier without reviews gets an empty list', async () => {
    const res = await ctx.as('courier2').get('/courier-reviews/received').expect(200);
    expect(res.body).toMatchObject({ averageRating: null, items: [], total: 0 });
  });

  it('every delivery reminds once about the courier, and about materials only when some are left', async () => {
    const reminder = async (id: number) =>
      (
        await ctx.prisma.notification.findMany({
          where: { userId: 1, refId: id, type: 'SUPPLY_REVIEW_REMINDER' },
        })
      ).map((n) => n.message);
    const first = await delivery();
    expect(await reminder(first)).toEqual([
      expect.stringMatching(/รีวิวผู้จัดส่งได้ และรีวิววัสดุ.* 1 รายการ/),
    ]);
    await ctx.as('requester1').put(`/supply-reviews/materials/${PEN}/mine`, { rating: 5 }).expect(200);
    const [message, ...rest] = await reminder(await delivery());
    expect(rest).toEqual([]);
    expect(message).toContain('รีวิวผู้จัดส่งได้');
    expect(message).not.toContain('รีวิววัสดุ');
  });
});
