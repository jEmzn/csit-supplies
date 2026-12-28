import { execFileSync } from 'child_process';
import { readdirSync, readFileSync, rmSync } from 'fs';
import { join } from 'path';
import { PrismaClient } from '@prisma/client';
import { bangkokDate, bangkokDateString } from '../src/common/time/bangkok';
import { AccountKey, createTestContext, expectError, TestContext } from './helpers';

const PEN = 5;
const USB = 10;
const NOTEBOOK = 1; // seeded reward: 20 points
const ONLY_DATE = [
  'nextTick',
  'setImmediate',
  'clearImmediate',
  'setTimeout',
  'clearTimeout',
  'setInterval',
  'clearInterval',
  'queueMicrotask',
  'hrtime',
  'performance',
] as const;

describe('Points and rewards (e2e)', () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await createTestContext();
    // fixed test price, so changing the sample prices does not affect these tests
    await ctx.prisma.reward.update({ where: { id: NOTEBOOK }, data: { pointCost: 20 } });
  });
  afterEach(async () => {
    jest.useRealTimers();
    await ctx.close();
  });

  /** Only Date is faked, so HTTP and Prisma keep their real timers. */
  const at = (date: Date) => jest.useFakeTimers({ now: date, doNotFake: [...ONLY_DATE] });
  type Requester = 'requester1' | 'requester2';
  const prepared = async (who: Requester = 'requester1', extra: object = {}, issuedQty = 1) => {
    const created = await ctx
      .as(who)
      .createRequisition({
        type: 'OFFICIAL',
        items: [
          { materialId: PEN, requestedQty: 1 },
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
        items: [PEN, USB].map((materialId) => ({ materialId, issuedQty })),
      })
      .expect(200);
    await ctx.as('officer').post(`/requisitions/${id}/prepare`).expect(200);
    return id;
  };
  const confirm = (who: AccountKey, id: number) =>
    ctx.as(who).post(`/requisitions/${id}/confirm-receipt`);
  /** Both sides confirm; returns receipt.pointsResult. */
  const receive = async (id: number, who: Requester = 'requester1') => {
    await confirm('officer', id).expect(200);
    return (await confirm(who, id).expect(200)).body.receipt.pointsResult as string;
  };
  const review = (materialId: number, rating: number, who: Requester = 'requester1') =>
    ctx.as(who).put(`/supply-reviews/materials/${materialId}/mine`, { rating });
  const me = async (who: Requester = 'requester1') =>
    (await ctx.as(who).get('/points/me').expect(200)).body;
  const balance = async (who?: Requester) => (await me(who)).balance as number;
  const give = (points: number, userId = 1) =>
    ctx.prisma.pointTransaction.create({ data: { userId, type: 'SUPPLY_REVIEW', amount: points } });
  const reward = (id = NOTEBOOK) => ctx.prisma.reward.findUniqueOrThrow({ where: { id } });
  const redeem = (rewardId = NOTEBOOK, pointCost = 20, who: Requester = 'requester1') =>
    ctx.as(who).post(`/rewards/${rewardId}/redeem`, { pointCost });
  const act = (who: AccountKey, id: number, action: 'hand-over' | 'cancel') =>
    ctx.as(who).post(`/redemptions/${id}/${action}`);
  const notes = (
    userId: number,
    type: 'PICKUP_POINTS' | 'NEW_REDEMPTION' | 'REDEMPTION_CANCELLED' | 'REDEMPTION_HANDED_OVER',
  ) => ctx.prisma.notification.findMany({ where: { userId, type }, orderBy: { id: 'asc' } });

  describe('earning (BR-P1 to BR-P4)', () => {
    it('a pickup earns 10 points only when both sides confirmed', async () => {
      const id = await prepared();
      const half = await confirm('requester1', id).expect(200);
      expect(half.body.receipt.pointsResult).toBeNull();
      expect(await balance()).toBe(0);
      const full = await confirm('officer', id).expect(200);
      expect(full.body.receipt.pointsResult).toBe('AWARDED');
      expect(await me()).toEqual({
        balance: 10,
        pickup: { points: 10, dailyCap: 1, monthlyCap: 4, earnedToday: 1, earnedThisMonth: 1 },
        reviewPoints: 5,
        courierReview: { points: 5, monthlyCap: 4, earnedThisMonth: 0 },
      });
      expect((await notes(1, 'PICKUP_POINTS')).map((n) => n.message)).toEqual([
        expect.stringContaining('ได้รับ 10 แต้ม'),
      ]);
    });

    it('both sides and two requisitions at the same moment: one award that day', async () => {
      const ids = [await prepared(), await prepared()];
      const res = await Promise.all(
        ids.flatMap((id) => [confirm('officer', id), confirm('requester1', id)]),
      );
      expect(res.map((r) => r.status)).toEqual([200, 200, 200, 200]);
      const rows = await ctx.prisma.requisition.findMany({ where: { id: { in: ids } } });
      expect(rows.map((r) => r.pickupPointsResult).sort()).toEqual(['AWARDED', 'DAILY_CAP']);
      expect(await balance()).toBe(10);
    });

    it('day and month caps follow midnight and month end in Bangkok', async () => {
      const ids: number[] = [];
      at(bangkokDate(2026, 11, 2, 8));
      for (let i = 0; i < 8; i++) ids.push(await prepared());
      const steps: [Date, string][] = [
        [bangkokDate(2026, 11, 2, 9), 'AWARDED'],
        [bangkokDate(2026, 11, 2, 23, 59, 59), 'DAILY_CAP'],
        [bangkokDate(2026, 11, 3, 0, 0, 0), 'AWARDED'], // one second later, still 2 Nov in UTC
        [bangkokDate(2026, 11, 9, 9), 'AWARDED'],
        [bangkokDate(2026, 11, 16, 9), 'AWARDED'],
        [bangkokDate(2026, 11, 30, 23, 59, 59), 'MONTHLY_CAP'],
        [bangkokDate(2026, 12, 1, 0, 0, 0), 'AWARDED'], // still 30 Nov in UTC
        [bangkokDate(2026, 12, 1, 6), 'DAILY_CAP'],
      ];
      for (const [i, [when, expected]] of steps.entries()) {
        at(when);
        expect([when.toISOString(), await receive(ids[i])]).toEqual([when.toISOString(), expected]);
      }
      expect(await me()).toMatchObject({
        balance: 50,
        pickup: { earnedToday: 1, earnedThisMonth: 1 },
      });
      // the capped pickups are still RECEIVED and the requester is told why
      expect(
        await ctx.prisma.requisition.count({ where: { id: { in: ids }, status: 'RECEIVED' } }),
      ).toBe(8);
      const messages = (await notes(1, 'PICKUP_POINTS')).map((n) => n.message);
      expect(messages[1]).toContain('วันนี้ได้แต้มมารับเองครบแล้ว');
      expect(messages[5]).toContain('เดือนนี้ได้แต้มมารับเองครบแล้ว');
    });

    it('a pickup with nothing issued earns nothing and uses no cap', async () => {
      expect(await receive(await prepared('requester1', {}, 0))).toBe('NOTHING_ISSUED');
      expect(await balance()).toBe(0);
      expect(await receive(await prepared())).toBe('AWARDED');
    });

    it('caps are per requester', async () => {
      expect(await receive(await prepared())).toBe('AWARDED');
      expect(await receive(await prepared('requester2'), 'requester2')).toBe('AWARDED');
      expect(await balance('requester2')).toBe(10);
    });

    it('an old requisition earns no pickup points and uses no cap, but its review counts', async () => {
      // seeded PREPARED requisition 1 (ST-001, PP-001) stands for one made before the system
      expect(await receive(1)).toBe('BEFORE_START');
      expect(await balance()).toBe(0);
      expect((await notes(1, 'PICKUP_POINTS'))[0].message).toContain('ก่อนเริ่มใช้ระบบแต้ม');
      expect((await review(1, 3).expect(200)).body.pointsEarned).toBe(5);
      expect(await receive(await prepared())).toBe('AWARDED');
      expect(await balance()).toBe(15);
    });

    it('a delivery earns no pickup points', async () => {
      const id = await prepared('requester1', {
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
      expect(await balance()).toBe(0);
      expect((await review(PEN, 1).expect(200)).body.pointsEarned).toBe(5);
    });

    it('a review earns 5 points once per material, whatever the stars', async () => {
      await receive(await prepared());
      const start = await balance();
      const double = await Promise.all([review(PEN, 1), review(PEN, 1)]);
      expect(double.map((r) => r.body.pointsEarned).sort()).toEqual([0, 5]);
      expect((await review(PEN, 5).expect(200)).body.pointsEarned).toBe(0);
      expect((await review(USB, 5).expect(200)).body.pointsEarned).toBe(5);
      expect(await balance()).toBe(start + 10);
      const list = await ctx.as('requester1').get('/points/me/transactions?pageSize=2').expect(200);
      expect(list.body).toMatchObject({ total: 3, page: 1, pageSize: 2 });
      expect(list.body.items[0]).toEqual({
        id: expect.any(Number),
        type: 'SUPPLY_REVIEW',
        amount: 5,
        requisition: null,
        materialName: 'ถ่าน AA',
        rewardName: null,
        createdAt: expect.any(String),
      });
    });
  });

  describe('rewards (BR-P5)', () => {
    const form = { name: 'ปากกา', description: null, pointCost: 5, stock: 3 };

    it('officers add, edit and close; requesters see open rewards only', async () => {
      const created = await ctx
        .as('officer')
        .post('/rewards', { ...form, name: '  ปากกา ' })
        .expect(201);
      expect(created.body).toEqual({ id: expect.any(Number), ...form, isActive: true });
      const url = `/rewards/${created.body.id}`;
      const edit = { ...form, pointCost: 8, stock: 0, isActive: true };
      const before = { ...form, isActive: true };
      await ctx.as('officer').put(url, { ...edit, previous: before }).expect(200);
      const ids = async (who: AccountKey) =>
        ((await ctx.as(who).get('/rewards').expect(200)).body as { id: number }[]).map((r) => r.id);
      expect(await ids('requester1')).toContain(created.body.id); // sold out is still listed
      await ctx
        .as('officer')
        .put(url, { ...edit, isActive: false, previous: edit })
        .expect(200);
      expect(await ids('requester1')).not.toContain(created.body.id);
      expect(await ids('officer')).toContain(created.body.id);
      await ctx.as('officer').put('/rewards/99999', { ...edit, previous: before }).expect(404);
    });

    it('rejects bad input', async () => {
      for (const bad of [
        { name: ' ' },
        { pointCost: 0 },
        { pointCost: 1.5 },
        { stock: -1 },
        { stock: null },
      ]) {
        const res = await ctx
          .as('officer')
          .post('/rewards', { ...form, ...bad })
          .expect(400);
        expectError(res.body, 'VALIDATION_ERROR');
      }
    });

    it('an edit does not overwrite a piece redeemed meanwhile', async () => {
      await give(20);
      await redeem().expect(201);
      const { name, description, pointCost, isActive } = await reward();
      const seen = { name, description, pointCost, stock: 20, isActive };
      const edit = { ...seen, stock: 25 };
      const res = await ctx
        .as('officer')
        .put(`/rewards/${NOTEBOOK}`, { ...edit, previous: seen })
        .expect(409);
      expect(res.body.error.message).toContain('19 ชิ้น');
      await ctx
        .as('officer')
        .put(`/rewards/${NOTEBOOK}`, { ...edit, previous: { ...seen, stock: 19 } })
        .expect(200);
      expect((await reward()).stock).toBe(25);
    });

    it("a stale page does not revert another officer's edit", async () => {
      const { name, description, pointCost, stock, isActive } = await reward();
      const seen = { name, description, pointCost, stock, isActive };
      const url = `/rewards/${NOTEBOOK}`;
      await ctx
        .as('officer')
        .put(url, { ...seen, pointCost: 60, previous: seen })
        .expect(200);
      const res = await ctx
        .as('officer')
        .put(url, { ...seen, isActive: false, previous: seen })
        .expect(409);
      expect(res.body.error.message).toContain('ถูกแก้ไขไปแล้ว');
      expect(await reward()).toMatchObject({ pointCost: 60, isActive: true });
    });

    it('the database itself refuses negative stock', async () => {
      await expect(
        ctx.prisma.reward.update({ where: { id: NOTEBOOK }, data: { stock: -1 } }),
      ).rejects.toThrow();
    });
  });

  describe('redeeming (BR-P6, BR-P7)', () => {
    it('charges and reserves at once, tells the officer, then hands over', async () => {
      await give(50);
      const res = await redeem().expect(201);
      expect(res.body).toMatchObject({
        requester: { id: 1 },
        rewardName: 'สมุดโน้ต A5',
        pointsSpent: 20,
        status: 'PENDING',
      });
      expect(await balance()).toBe(30);
      expect((await reward()).stock).toBe(19);
      expect(await notes(3, 'NEW_REDEMPTION')).toHaveLength(1);
      const bell = await ctx.as('officer').get('/notifications').expect(200);
      expect(bell.body.unreadByRefType.REDEMPTION).toBe(1);

      const done = await act('officer', res.body.id, 'hand-over').expect(200);
      expect(done.body).toMatchObject({ status: 'HANDED_OVER', handedOverBy: { id: 3 } });
      expect(await notes(1, 'REDEMPTION_HANDED_OVER')).toHaveLength(1);
      for (const [who, action] of [
        ['officer', 'hand-over'],
        ['officer', 'cancel'],
        ['requester1', 'cancel'],
      ] as const) {
        expectError(
          (await act(who, res.body.id, action).expect(409)).body,
          'INVALID_STATUS_TRANSITION',
        );
      }
      expect(await balance()).toBe(30);
      expect((await reward()).stock).toBe(19);
    });

    it.each(['requester1', 'officer'] as const)(
      '%s cancels: points and piece come back once',
      async (who) => {
        await give(20);
        const { id } = (await redeem().expect(201)).body;
        // a later price change must not change the refund
        await ctx.prisma.reward.update({
          where: { id: NOTEBOOK },
          data: { pointCost: 99, isActive: false },
        });
        const res = await act(who, id, 'cancel').expect(200);
        expect(res.body).toMatchObject({
          status: 'CANCELLED',
          cancelledBy: { id: who === 'officer' ? 3 : 1 },
        });
        await act(who, id, 'cancel').expect(409);
        expect(await balance()).toBe(20);
        expect((await reward()).stock).toBe(20);
        expect(await notes(1, 'REDEMPTION_CANCELLED')).toHaveLength(who === 'officer' ? 1 : 0);
      },
    );

    it('refuses without enough points, stock, an open reward or the shown price', async () => {
      await give(19);
      expect((await redeem().expect(409)).body.error.message).toBe(
        'แต้มไม่พอ ต้องใช้ 20 แต้ม คุณมี 19 แต้ม',
      );
      expect((await reward()).stock).toBe(20); // reservation rolled back
      await give(1);
      expect((await redeem(NOTEBOOK, 10).expect(409)).body.error.message).toContain('20 แต้ม');
      await ctx.prisma.reward.update({ where: { id: NOTEBOOK }, data: { stock: 0 } });
      expect((await redeem().expect(409)).body.error.message).toContain('หมดแล้ว');
      await ctx.prisma.reward.update({
        where: { id: NOTEBOOK },
        data: { stock: 5, isActive: false },
      });
      expect((await redeem().expect(409)).body.error.message).toContain('ปิดให้แลก');
      await redeem(99999).expect(404);
      expect(await balance()).toBe(20);
      expect(await ctx.prisma.rewardRedemption.count()).toBe(0);
    });

    it('simultaneous redeems never overspend points', async () => {
      await give(50);
      const res = await Promise.all(Array.from({ length: 5 }, () => redeem()));
      expect(res.map((r) => r.status).sort()).toEqual([201, 201, 409, 409, 409]);
      expect(await balance()).toBe(10);
      expect((await reward()).stock).toBe(18);
    });

    it('two requesters and one last piece: one gets it', async () => {
      await give(20, 1);
      await give(20, 2);
      await ctx.prisma.reward.update({ where: { id: NOTEBOOK }, data: { stock: 1 } });
      const res = await Promise.all([redeem(), redeem(NOTEBOOK, 20, 'requester2')]);
      expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
      expect((await reward()).stock).toBe(0);
      expect((await balance('requester1')) + (await balance('requester2'))).toBe(20);
    });

    it('hand over, cancel by officer and by requester at the same moment: exactly one wins', async () => {
      for (let round = 0; round < 6; round++) {
        await ctx.prisma.pointTransaction.deleteMany();
        await ctx.prisma.rewardRedemption.deleteMany();
        await ctx.prisma.reward.update({ where: { id: NOTEBOOK }, data: { stock: 20 } });
        await give(20);
        const { id } = (await redeem().expect(201)).body;
        const actions = [
          () => act('officer', id, 'hand-over'),
          () => act('officer', id, 'cancel'),
          () => act('requester1', id, 'cancel'),
        ];
        const order = [0, 1, 2].map((i) => actions[(i + round) % 3]);
        const res = await Promise.all(order.map((run) => run()));
        expect(res.map((r) => r.status).sort()).toEqual([200, 409, 409]);
        const { status } = await ctx.prisma.rewardRedemption.findUniqueOrThrow({ where: { id } });
        expect(await balance()).toBe(status === 'CANCELLED' ? 20 : 0);
        expect((await reward()).stock).toBe(status === 'CANCELLED' ? 20 : 19);
      }
    });
  });

  it('permissions: own points and redemptions only (BR-P8)', async () => {
    await give(20);
    const { id } = (await redeem().expect(201)).body;
    await act('requester2', id, 'cancel').expect(404);
    await act('requester1', id, 'hand-over').expect(403);
    const other = await ctx.as('requester2').get('/redemptions/mine').expect(200);
    expect(other.body.total).toBe(0);
    expect((await ctx.as('requester1').get('/redemptions/mine').expect(200)).body.total).toBe(1);
    expect((await ctx.as('requester2').get('/points/me/transactions').expect(200)).body.total).toBe(
      0,
    );
    for (const status of ['PENDING', 'HANDED_OVER']) {
      const list = await ctx.as('officer').get(`/redemptions?status=${status}`).expect(200);
      expect(list.body.total).toBe(status === 'PENDING' ? 1 : 0);
    }
    await ctx.as('officer').get('/redemptions?status=NOPE').expect(400);
    for (const who of ['officer', 'courier1', 'head'] as const) {
      await ctx.as(who).get('/points/me').expect(403);
      await ctx.as(who).get('/redemptions/mine').expect(403);
      await ctx.as(who).post(`/rewards/${NOTEBOOK}/redeem`, { pointCost: 20 }).expect(403);
    }
    for (const who of ['requester1', 'courier1', 'head'] as const) {
      await ctx.as(who).get('/redemptions').expect(403);
      await ctx.as(who).post('/rewards', {}).expect(403);
      await ctx.as(who).put(`/rewards/${NOTEBOOK}`, {}).expect(403);
    }
    await ctx.as('courier1').get('/rewards').expect(403);
    await ctx.as('head').get('/rewards').expect(403);
  });
});

/** The real migration files against a database that already holds data. */
it('migration: existing requisitions stay outside the pickup points, existing reviews get theirs', async () => {
  const dir = join(__dirname, '../prisma');
  const file = join(dir, 'points-migration-test.db');
  const url = `file:${file}`;
  const clean = () => ['', '-journal'].forEach((s) => rmSync(file + s, { force: true }));
  clean();
  const execute = (sql: string) =>
    execFileSync('npx', ['prisma', 'db', 'execute', '--url', url, '--stdin'], {
      cwd: join(__dirname, '..'),
      input: sql,
      stdio: ['pipe', 'ignore', 'inherit'],
    });
  const names = readdirSync(join(dir, 'migrations'))
    .filter((n) => /^\d/.test(n))
    .sort();
  const sqlOf = (n: string) => readFileSync(join(dir, 'migrations', n, 'migration.sql'), 'utf8');
  const points = names.findIndex((n) => n.endsWith('_points_rewards'));
  const prisma = new PrismaClient({ datasourceUrl: url });
  try {
    execute(names.slice(0, points).map(sqlOf).join('\n'));
    execute(`
      INSERT INTO "User" ("id","name","email","passwordHash","role") VALUES (1,'ก','a@b.c','x','REQUESTER');
      INSERT INTO "Category" ("id","name") VALUES (1,'ก');
      INSERT INTO "Material" ("id","code","name","categoryId","unit") VALUES (1,'M','ก',1,'อัน');
      INSERT INTO "Requisition" ("id","number","requesterId","type","status") VALUES (1,'REQ-1',1,'OFFICIAL','PREPARED');
      INSERT INTO "SupplyReview" ("reviewerId","materialId","rating","updatedAt") VALUES (1,1,4,CURRENT_TIMESTAMP);
    `);
    execute(sqlOf(names[points]));
    const old = await prisma.requisition.findUniqueOrThrow({ where: { id: 1 } });
    expect(old).toMatchObject({
      number: 'REQ-1',
      status: 'PREPARED',
      pointsEligible: false,
      pickupPointsResult: null,
    });
    expect(await prisma.pointTransaction.findMany()).toEqual([
      expect.objectContaining({ userId: 1, type: 'SUPPLY_REVIEW', amount: 5 }),
    ]);
  } finally {
    await prisma.$disconnect();
    clean();
  }
});
