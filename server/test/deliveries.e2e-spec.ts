import sharp from 'sharp';
import { bangkokDateString } from '../src/common/time/bangkok';
import { createTestContext, expectError, TestContext } from './helpers';

/** "YYYY-MM-DD" in Bangkok, `days` from today. */
const dayFromToday = (days: number) => bangkokDateString(new Date(Date.now() + days * 86_400_000));

describe('Delivery (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestContext();
    await setAllCouriersReady();
  });
  afterAll(() => ctx.close());

  /** Couriers start as "not ready" (BR-D10) and cannot accept jobs until they switch. */
  const setAllCouriersReady = async () => {
    for (const courier of ['courier1', 'courier2'] as const) {
      await ctx.as(courier).put('/couriers/me/availability', { available: true }).expect(200);
    }
  };

  const deliveryBody = (delivery: object = {}) => ({
    type: 'ROOM_ACTIVITY',
    roomId: 1,
    otherLocation: null,
    fulfillmentMethod: 'DELIVERY',
    delivery: {
      roomId: null,
      otherLocation: 'ห้องพักอาจารย์ SC2-310',
      date: dayFromToday(0),
      slot: 'MORNING',
      handoverMethod: 'DROP_OFF',
      note: 'วางที่โต๊ะหน้าห้องได้',
      ...delivery,
    },
    items: [{ materialId: 5, requestedQty: 1 }],
  });

  /** Requester1 creates a DELIVERY requisition, the officer acknowledges and (optionally) prepares it. */
  const preparedDelivery = async (delivery: object = {}, prepare = true): Promise<number> => {
    const created = await ctx
      .as('requester1')
      .createRequisition(deliveryBody(delivery))
      .expect(201);
    const id: number = created.body.id;
    await ctx
      .as('officer')
      .post(`/requisitions/${id}/acknowledge`, { fundSource: 'STATE_BUDGET', items: [{ materialId: 5, issuedQty: 1 }] })
      .expect(200);
    if (prepare) await ctx.as('officer').post(`/requisitions/${id}/prepare`).expect(200);
    return id;
  };

  const notificationsOf = async (who: 'requester1' | 'courier1' | 'courier2' | 'officer') =>
    (await ctx.as(who).get('/notifications').expect(200)).body.items as {
      type: string;
      refId: number;
      message: string;
    }[];

  describe('UC-03: choose how to receive the materials', () => {
    it('creates a PICKUP requisition by default (delivery = null)', async () => {
      const res = await ctx
        .as('requester1')
        .createRequisition({ type: 'OFFICIAL', items: [{ materialId: 5, requestedQty: 1 }] })
        .expect(201);
      expect(res.body).toMatchObject({ fulfillmentMethod: 'PICKUP', delivery: null });
    });

    it('creates a DELIVERY requisition with the delivery details', async () => {
      const res = await ctx
        .as('requester1')
        .createRequisition(deliveryBody({ startTime: '09:30', endTime: '11:15' }))
        .expect(201);
      expect(res.body).toMatchObject({
        status: 'PENDING',
        fulfillmentMethod: 'DELIVERY',
        delivery: {
          room: null,
          otherLocation: 'ห้องพักอาจารย์ SC2-310',
          location: 'ห้องพักอาจารย์ SC2-310',
          date: dayFromToday(0),
          slot: 'MORNING',
          startTime: '09:30',
          endTime: '11:15',
          handoverMethod: 'DROP_OFF',
          note: 'วางที่โต๊ะหน้าห้องได้',
          courier: null,
          resultNote: null,
          photos: [],
        },
      });
      const mine = await ctx.as('requester1').get('/requisitions/mine').expect(200);
      expect(mine.body.items[0]).toMatchObject({
        id: res.body.id,
        fulfillmentMethod: 'DELIVERY',
        deliveryDate: dayFromToday(0),
      });
    });

    it('requires the requester signature for a DELIVERY requisition', async () => {
      await ctx.as('requester1').createRequisition(deliveryBody()).expect(201);
      const res = await ctx.as('requester1').createRequisition(deliveryBody(), null).expect(400);
      expectError(res.body, 'VALIDATION_ERROR');
      expect(res.body.error.details[0].field).toBe('signature');
    });

    it('uses the delivery room name as the delivery location', async () => {
      const res = await ctx
        .as('requester1')
        .createRequisition(deliveryBody({ roomId: 2, otherLocation: 'ignored' }))
        .expect(201);
      expect(res.body.delivery).toMatchObject({
        room: { id: 2, name: 'SC2-202' },
        otherLocation: null,
        location: 'SC2-202',
      });
    });

    it('requires a registered room and the requested date and time for advance delivery', async () => {
      const noRoom = await ctx.as('requester1')
        .createRequisition(deliveryBody({ schedule: 'NORMAL' })).expect(400);
      expect(noRoom.body.error.details).toEqual(expect.arrayContaining([
        expect.objectContaining({ field: 'delivery.roomId' }),
      ]));
      const noTime = await ctx.as('requester1')
        .createRequisition(deliveryBody({ schedule: 'ADVANCE', roomId: 1 })).expect(400);
      expect(noTime.body.error.details).toEqual(expect.arrayContaining([
        expect.objectContaining({ field: 'delivery.startTime' }),
        expect.objectContaining({ field: 'delivery.endTime' }),
      ]));
      const advance = await ctx.as('requester1').createRequisition(deliveryBody({
        schedule: 'ADVANCE', roomId: 1, date: dayFromToday(1), slot: undefined, startTime: '13:00', endTime: '15:00',
      })).expect(201);
      expect(advance.body.delivery).toMatchObject({
        location: 'SC2-201', otherLocation: null, startTime: '13:00', endTime: '15:00', slot: 'AFTERNOON',
      });
    });

    it.each([
      ['no delivery details', { delivery: null }, 'delivery'],
      [
        'no place',
        { delivery: { ...deliveryBody().delivery, otherLocation: '' } },
        'delivery.otherLocation',
      ],
      [
        'unknown room',
        { delivery: { ...deliveryBody().delivery, roomId: 9999 } },
        'delivery.roomId',
      ],
      [
        'a past date',
        { delivery: { ...deliveryBody().delivery, date: dayFromToday(-1) } },
        'delivery.date',
      ],
      ['no slot', { delivery: { ...deliveryBody().delivery, slot: undefined } }, 'delivery.slot'],
      ['only a start time', { delivery: { ...deliveryBody().delivery, startTime: '09:30' } }, 'delivery.endTime'],
      [
        'an end time before the start time',
        { delivery: { ...deliveryBody().delivery, startTime: '11:15', endTime: '09:30' } },
        'delivery.endTime',
      ],
      [
        'an invalid time',
        { delivery: { ...deliveryBody().delivery, startTime: '24:30', endTime: '11:15' } },
        'delivery.startTime',
      ],
    ])('rejects %s with 400 on the field', async (_label, patch, field) => {
      const res = await ctx
        .as('requester1')
        .createRequisition({ ...deliveryBody(), ...patch })
        .expect(400);
      expectError(res.body, 'VALIDATION_ERROR');
      expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
    });
  });

  describe('UC-06 → UC-10: prepared delivery enters the queue', () => {
    it('notifies every courier and tells the requester to wait for delivery', async () => {
      const id = await preparedDelivery();
      const detail = await ctx.as('officer').get(`/requisitions/${id}`).expect(200);
      expect(detail.body).toMatchObject({ status: 'PREPARED', fulfillmentMethod: 'DELIVERY' });

      for (const courier of ['courier1', 'courier2'] as const) {
        const job = (await notificationsOf(courier)).find((n) => n.refId === id);
        expect(job).toMatchObject({ type: 'NEW_DELIVERY_JOB' });
        expect(job!.message).toContain('ห้องพักอาจารย์ SC2-310');
      }
      const requester = (await notificationsOf('requester1')).find(
        (n) => n.refId === id && n.type === 'REQUISITION_PREPARED',
      );
      expect(requester!.message).toContain('รอผู้จัดส่งวัสดุ');
    });

    it('does not notify couriers when the requester picks up', async () => {
      const created = await ctx
        .as('requester1')
        .createRequisition({ type: 'OFFICIAL', items: [{ materialId: 5, requestedQty: 1 }] })
        .expect(201);
      const id: number = created.body.id;
      await ctx
        .as('officer')
        .post(`/requisitions/${id}/acknowledge`, { fundSource: 'STATE_BUDGET', items: [{ materialId: 5, issuedQty: 1 }] })
        .expect(200);
      await ctx.as('officer').post(`/requisitions/${id}/prepare`).expect(200);
      expect((await notificationsOf('courier1')).some((n) => n.refId === id)).toBe(false);
      const requester = (await notificationsOf('requester1')).find(
        (n) => n.refId === id && n.type === 'REQUISITION_PREPARED',
      );
      expect(requester!.message).toContain('สามารถมารับวัสดุได้');
    });

    it('couriers cannot open requisitions or purchase requests through the requester / officer API', async () => {
      const id = await preparedDelivery();
      await ctx.as('courier1').get(`/requisitions/${id}`).expect(403);
      await ctx.as('courier1').get('/requisitions').expect(403);
      await ctx.as('courier1').get('/purchase-requests/1').expect(403);
    });
  });

  describe('UC-10: courier queue', () => {
    beforeAll(async () => {
      await ctx.reseed();
      await setAllCouriersReady();
    });

    it('lists the queue by wanted date with due groups; only couriers may call it', async () => {
      const later = await preparedDelivery({ date: dayFromToday(3), slot: 'ANY' });
      const todayAfternoon = await preparedDelivery({ slot: 'AFTERNOON' });
      const laterMorning = await preparedDelivery({ startTime: '10:15', endTime: '11:30' });
      const todayMorning = await preparedDelivery({ startTime: '08:30', endTime: '09:45' });
      await preparedDelivery({}, false); // acknowledged only: not in the queue yet

      const res = await ctx.as('courier1').get('/deliveries?scope=queue').expect(200);
      expect(res.body.items.map((j: { id: number }) => j.id)).toEqual([
        todayMorning,
        laterMorning,
        todayAfternoon,
        later,
      ]);
      expect(res.body.items[0]).toMatchObject({
        status: 'PREPARED',
        requester: { id: 1 },
        location: 'ห้องพักอาจารย์ SC2-310',
        date: dayFromToday(0),
        slot: 'MORNING',
        startTime: '08:30',
        endTime: '09:45',
        handoverMethod: 'DROP_OFF',
        itemCount: 1,
        courier: null,
        due: 'TODAY',
      });
      expect(res.body.items[3].due).toBe('UPCOMING');
      expect(res.body.total).toBe(4);

      await ctx.as('officer').get('/deliveries').expect(403);
      await ctx.as('requester1').get('/deliveries').expect(403);
    });

    it("opens a queued job; pickups and other couriers' jobs are 404", async () => {
      const id = await preparedDelivery();
      const detail = await ctx.as('courier2').get(`/deliveries/${id}`).expect(200);
      expect(detail.body).toMatchObject({ id, fulfillmentMethod: 'DELIVERY', status: 'PREPARED' });
      await ctx.as('courier1').post(`/deliveries/${id}/accept`).expect(200);
      await ctx.as('courier2').get(`/deliveries/${id}`).expect(404);
      await ctx.as('courier1').get(`/deliveries/${id}`).expect(200);
      await ctx.as('courier1').get('/deliveries/1').expect(404); // seeded pickup requisition
    });

    it('uses the room duration for a normal delivery estimate without restricting when it starts', async () => {
      const id = await preparedDelivery({
        schedule: 'NORMAL', roomId: 1, date: undefined, slot: undefined,
      });
      const detail = await ctx.as('requester1').get(`/requisitions/${id}`).expect(200);
      const { requestedAt, delivery } = detail.body;
      expect(delivery).toMatchObject({
        date: null, startTime: null, endTime: null, durationMinutes: 15,
      });
      expect(Date.parse(delivery.estimatedArrivalAt) - Date.parse(requestedAt)).toBe(15 * 60_000);

      const queue = await ctx.as('courier1').get('/deliveries?scope=queue').expect(200);
      expect(queue.body.items.find((job: { id: number }) => job.id === id)).toMatchObject({
        date: null, due: null, location: 'SC2-201', durationMinutes: 15,
        estimatedArrivalAt: delivery.estimatedArrivalAt,
      });
      await ctx.as('courier1').post(`/deliveries/${id}/accept`).expect(200);
      await ctx.as('courier1').post(`/deliveries/${id}/start`).expect(200);
    });
  });

  describe('UC-10: accept / release', () => {
    it('accepting records the courier; the job leaves the queue and shows in "mine"', async () => {
      const id = await preparedDelivery();
      const res = await ctx.as('courier1').post(`/deliveries/${id}/accept`).expect(200);
      expect(res.body).toMatchObject({
        status: 'ASSIGNED',
        delivery: { courier: { id: 4, name: 'คุณสมศักดิ์ ส่งไว' } },
      });
      expect(res.body.delivery.assignedAt).toMatch(/\+07:00$/);
      const queue = await ctx.as('courier2').get('/deliveries?scope=queue').expect(200);
      expect(queue.body.items.some((j: { id: number }) => j.id === id)).toBe(false);
      const mine = await ctx.as('courier1').get('/deliveries?scope=mine').expect(200);
      expect(mine.body.items.some((j: { id: number }) => j.id === id)).toBe(true);
      // the requester sees who took the job
      const own = await ctx.as('requester1').get(`/requisitions/${id}`).expect(200);
      expect(own.body.delivery.courier.name).toBe('คุณสมศักดิ์ ส่งไว');
    });

    it('two couriers accepting at the same time: one 200, one 409', async () => {
      const id = await preparedDelivery();
      const results = await Promise.all([
        ctx.as('courier1').post(`/deliveries/${id}/accept`),
        ctx.as('courier2').post(`/deliveries/${id}/accept`),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expectError(results.find((r) => r.status === 409)!.body, 'INVALID_STATUS_TRANSITION');
    });

    it('cannot accept a pickup requisition or one that is not prepared', async () => {
      const notPrepared = await preparedDelivery({}, false);
      const res = await ctx.as('courier1').post(`/deliveries/${notPrepared}/accept`).expect(409);
      expect(res.body.error.message).toContain('ยังจัดเตรียมไม่เสร็จ');
      await ctx.as('courier1').post('/deliveries/3/accept').expect(404); // seeded pickup
    });

    it('releasing returns the job to the queue; only the courier who took it may release', async () => {
      const id = await preparedDelivery();
      await ctx.as('courier1').post(`/deliveries/${id}/accept`).expect(200);
      await ctx.as('courier2').post(`/deliveries/${id}/release`).expect(404);
      const res = await ctx.as('courier1').post(`/deliveries/${id}/release`).expect(200);
      expect(res.body).toMatchObject({
        status: 'PREPARED',
        delivery: { courier: null, assignedAt: null },
      });
      const queue = await ctx.as('courier2').get('/deliveries?scope=queue').expect(200);
      expect(queue.body.items.some((j: { id: number }) => j.id === id)).toBe(true);
      await ctx.as('courier2').post(`/deliveries/${id}/accept`).expect(200);
    });
  });

  describe('UC-10: courier availability (BR-D10)', () => {
    const summary = async () =>
      (await ctx.as('requester1').get('/couriers/availability').expect(200)).body;
    beforeAll(() => ctx.reseed());
    afterAll(setAllCouriersReady);

    it('starts as not ready; the switch is saved per courier and counted for requesters', async () => {
      const mine = await ctx.as('courier1').get('/couriers/me/availability').expect(200);
      expect(mine.body).toEqual({ available: false });
      expect(await summary()).toEqual({ availableCount: 0, onlineCount: 0, totalCount: 2 });

      const res = await ctx
        .as('courier1')
        .put('/couriers/me/availability', { available: true })
        .expect(200);
      expect(res.body).toEqual({ available: true });
      const other = await ctx.as('courier2').get('/couriers/me/availability').expect(200);
      expect(other.body).toEqual({ available: false });
      expect(await summary()).toEqual({ availableCount: 1, onlineCount: 1, totalCount: 2 });
    });

    it('a courier who is not ready sees the queue but cannot accept; taken jobs go on as usual', async () => {
      const [taken, waiting] = [await preparedDelivery(), await preparedDelivery()];
      await ctx.as('courier1').put('/couriers/me/availability', { available: true }).expect(200);
      await ctx.as('courier1').post(`/deliveries/${taken}/accept`).expect(200);
      await ctx.as('courier1').put('/couriers/me/availability', { available: false }).expect(200);

      const queue = await ctx.as('courier1').get('/deliveries?scope=queue').expect(200);
      expect(queue.body.items.some((j: { id: number }) => j.id === waiting)).toBe(true);
      const res = await ctx.as('courier1').post(`/deliveries/${waiting}/accept`).expect(409);
      expectError(res.body, 'INVALID_STATUS_TRANSITION');
      expect(res.body.error.message).toContain('ไม่พร้อมรับงาน');
      const job = await ctx.as('courier1').get(`/deliveries/${waiting}`).expect(200);
      expect(job.body.status).toBe('PREPARED');

      await ctx.as('courier1').post(`/deliveries/${taken}/start`).expect(200);
    });

    it('validates the body and the role', async () => {
      const res = await ctx
        .as('courier1')
        .put('/couriers/me/availability', { available: 'yes' })
        .expect(400);
      expectError(res.body, 'VALIDATION_ERROR');
      await ctx.as('requester1').put('/couriers/me/availability', { available: true }).expect(403);
      await ctx.as('officer').get('/couriers/me/availability').expect(403);
      await ctx.as('courier1').get('/couriers/availability').expect(403);
    });
  });

  describe('Unassigned delivery and pickup', () => {
    beforeAll(async () => {
      await ctx.reseed();
      await setAllCouriersReady();
    });

    it('offers pickup after 30 minutes and allows pickup after choosing to wait', async () => {
      const id = await preparedDelivery();
      const offers = async (who: 'requester1' | 'requester2') =>
        (await ctx.as(who).get('/requisitions/mine/pickup-offers').expect(200)).body;

      expect(await offers('requester1')).toEqual([]);
      await ctx.prisma.requisition.update({
        where: { id },
        data: { preparedAt: new Date(Date.now() - 30 * 60_000) },
      });
      expect(await offers('requester1')).toEqual([{ id, number: expect.any(String) }]);
      expect(await offers('requester2')).toEqual([]);
      await ctx.as('requester2').post(`/requisitions/${id}/pickup`).expect(404);
      await ctx.as('requester1').post(`/requisitions/${id}/pickup-offer/dismiss`).expect(204);
      expect(await offers('requester1')).toEqual([]);

      const pickup = await ctx.as('requester1').post(`/requisitions/${id}/pickup`).expect(200);
      expect(pickup.body).toMatchObject({ status: 'PREPARED', fulfillmentMethod: 'PICKUP', delivery: null });
      expect(pickup.body.items[0].issuedQty).toBe(1);
      await ctx.as('courier1').post(`/deliveries/${id}/accept`).expect(404);
    });

    it('rejects pickup once a courier has taken the job', async () => {
      const id = await preparedDelivery();
      await ctx.as('courier1').post(`/deliveries/${id}/accept`).expect(200);
      await ctx.as('requester1').post(`/requisitions/${id}/pickup`).expect(409);
    });

    it('requires a live courier for normal delivery and only allows advance delivery from tomorrow', async () => {
      await ctx.prisma.user.updateMany({
        where: { role: 'COURIER' },
        data: { courierAvailable: false, courierLastSeenAt: new Date(Date.now() - 120_000) },
      });

      const normal = deliveryBody({ schedule: 'NORMAL', roomId: 1, date: undefined, slot: undefined });
      await ctx.as('requester1').createRequisition(normal).expect(409);
      const advance = { schedule: 'ADVANCE', roomId: 1, startTime: '13:00', endTime: '15:00', slot: undefined };
      const sameDay = await ctx.as('requester1').createRequisition(deliveryBody(advance)).expect(400);
      expect(sameDay.body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'delivery.date' })]));
      await ctx.as('requester1').createRequisition(deliveryBody({ ...advance, date: dayFromToday(1) })).expect(201);
      await ctx.as('courier1').post('/couriers/me/heartbeat').expect(204);
      await ctx.as('requester1').createRequisition(normal).expect(201);
      await setAllCouriersReady();
    });
  });

  describe('UC-10: start delivery', () => {
    it('cannot start before the wanted date', async () => {
      const id = await preparedDelivery({ date: dayFromToday(2) });
      await ctx.as('courier1').post(`/deliveries/${id}/accept`).expect(200);
      const res = await ctx.as('courier1').post(`/deliveries/${id}/start`).expect(409);
      expect(res.body.error.message).toContain('ยังไม่ถึงวันที่');
    });

    it('starts on the wanted date, notifies the requester; release is no longer possible', async () => {
      const id = await preparedDelivery();
      await ctx.as('courier1').post(`/deliveries/${id}/start`).expect(404); // not taken yet
      await ctx.as('courier1').post(`/deliveries/${id}/accept`).expect(200);
      await ctx.as('courier2').post(`/deliveries/${id}/start`).expect(404);
      const res = await ctx.as('courier1').post(`/deliveries/${id}/start`).expect(200);
      expect(res.body.status).toBe('OUT_FOR_DELIVERY');
      expect(res.body.delivery.outForDeliveryAt).toMatch(/\+07:00$/);
      const n = (await notificationsOf('requester1')).find(
        (x) => x.refId === id && x.type === 'DELIVERY_STARTED',
      );
      expect(n!.message).toBe(`คุณสมศักดิ์ ส่งไว เริ่มจัดส่งวัสดุตามใบเบิก ${res.body.number} แล้ว`);
      const release = await ctx.as('courier1').post(`/deliveries/${id}/release`).expect(409);
      expect(release.body.error.message).toContain('ไม่สามารถคืนงานได้');
    });
  });

  describe('UC-10: confirm delivery with evidence', () => {
    let png: Buffer;
    beforeAll(async () => {
      png = await sharp({
        create: { width: 40, height: 30, channels: 3, background: { r: 200, g: 120, b: 40 } },
      })
        .png()
        .toBuffer();
    });

    const outForDelivery = async (delivery: object = {}) => {
      const id = await preparedDelivery(delivery);
      await ctx.as('courier1').post(`/deliveries/${id}/accept`).expect(200);
      await ctx.as('courier1').post(`/deliveries/${id}/start`).expect(200);
      return id;
    };
    const deliver = (
      id: number,
      fields: Record<string, string>,
      photos = 0,
      who: 'courier1' | 'courier2' = 'courier1',
    ) => {
      let req = ctx.as(who).post(`/deliveries/${id}/deliver`);
      for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
      for (let i = 0; i < photos; i += 1) req = req.attach('photos', png, `photo-${i}.png`);
      return req;
    };

    it('HAND_OVER: no photo; requester is notified and stock is unchanged', async () => {
      const id = await outForDelivery({ handoverMethod: 'HAND_OVER' });
      const before = await ctx.stockOf(5);
      const res = await deliver(id, { note: 'ส่งให้อาจารย์โดยตรง' }).expect(200);
      expect(res.body).toMatchObject({
        status: 'DELIVERED',
        delivery: { handoverMethod: 'HAND_OVER', resultNote: 'ส่งให้อาจารย์โดยตรง', photos: [] },
      });
      expect(res.body.delivery).not.toHaveProperty('handoverResult');
      expect(res.body.delivery).not.toHaveProperty('dropSpot');
      expect(await ctx.stockOf(5)).toEqual(before);
      const n = (await notificationsOf('requester1')).find(
        (x) => x.refId === id && x.type === 'DELIVERED',
      );
      expect(n!.message).toContain('จัดส่งถึงมือแล้ว');
      const history = await ctx.as('courier1').get('/deliveries?scope=history').expect(200);
      expect(history.body.items[0]).toMatchObject({
        id,
        status: 'DELIVERED',
        handoverMethod: 'HAND_OVER',
        due: null,
      });
    });

    it('HAND_OVER: attaching a photo is refused', async () => {
      const id = await outForDelivery({ handoverMethod: 'HAND_OVER' });
      const res = await deliver(id, {}, 1).expect(400);
      expect(res.body.error.details[0].field).toBe('photos');
    });

    it('DROP_OFF: needs exactly 1 photo; evidence is visible to requester / officer / the courier only', async () => {
      const id = await outForDelivery();
      const missing = await deliver(id, {}).expect(400);
      expect(missing.body.error.details.map((d: { field: string }) => d.field)).toEqual(['photos']);
      const tooMany = await deliver(id, {}, 2).expect(400);
      expect(tooMany.body.error.details[0].field).toBe('photos');

      const res = await deliver(id, { note: 'วางไว้ใต้โต๊ะ' }, 1).expect(200);
      expect(res.body.delivery).toMatchObject({ handoverMethod: 'DROP_OFF', resultNote: 'วางไว้ใต้โต๊ะ' });
      expect(res.body.delivery.photos).toHaveLength(1);
      const url: string = res.body.delivery.photos[0].url;
      expect(url).toMatch(new RegExp(`^/requisitions/${id}/delivery-photos/\\d+$`));
      const n = (await notificationsOf('requester1')).find(
        (x) => x.refId === id && x.type === 'DELIVERED',
      );
      expect(n!.message).toContain('วางไว้ ณ จุดที่ระบุ');

      for (const who of ['requester1', 'officer', 'courier1'] as const) {
        const photo = await ctx.as(who).get(url).expect(200);
        expect(photo.headers['content-type']).toBe('image/webp');
      }
      for (const who of ['requester2', 'courier2'] as const) await ctx.as(who).get(url).expect(404);
      await ctx.http().get(`/api/v1${url}`).expect(401);
    });

    it('rejects unreadable photos and deliveries by another courier / in the wrong status', async () => {
      const id = await outForDelivery();
      const bad = await ctx
        .as('courier1')
        .post(`/deliveries/${id}/deliver`)
        .attach('photos', Buffer.from('not an image'), 'x.png')
        .expect(400);
      expect(bad.body.error.details[0].field).toBe('photos');
      await deliver(id, {}, 1, 'courier2').expect(404);
      await deliver(id, {}, 1).expect(200);
      await deliver(id, {}, 1).expect(409);
    });
  });

  describe('tracking (requester / officer)', () => {
    it('the officer PREPARED filter keeps requisitions that moved on to delivery', async () => {
      const id = await preparedDelivery();
      await ctx.as('courier1').post(`/deliveries/${id}/accept`).expect(200);
      const prepared = await ctx
        .as('officer')
        .get('/requisitions?status=PREPARED&pageSize=100')
        .expect(200);
      expect(prepared.body.items.find((r: { id: number }) => r.id === id)).toMatchObject({
        status: 'ASSIGNED',
        fulfillmentMethod: 'DELIVERY',
      });
      const assigned = await ctx
        .as('officer')
        .get('/requisitions?status=ASSIGNED&pageSize=100')
        .expect(200);
      expect(assigned.body.items.map((r: { id: number }) => r.id)).toContain(id);
      const pending = await ctx
        .as('officer')
        .get('/requisitions?status=PENDING&pageSize=100')
        .expect(200);
      expect(pending.body.items.map((r: { id: number }) => r.id)).not.toContain(id);
    });

    it('a requester cannot cancel once the officer has acknowledged (delivery stages included)', async () => {
      const id = await preparedDelivery();
      await ctx.as('courier1').post(`/deliveries/${id}/accept`).expect(200);
      const res = await ctx.as('requester1').post(`/requisitions/${id}/cancel`).expect(409);
      expect(res.body.error.message).toContain('รับทราบใบเบิกนี้แล้ว');
    });
  });
});
