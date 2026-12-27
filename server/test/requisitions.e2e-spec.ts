import { BANGKOK_ISO, createTestContext, currentPrefix, expectError, TestContext } from './helpers';

describe('Requisitions (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestContext();
  });
  afterAll(() => ctx.close());

  const roomBody = {
    type: 'ROOM_ACTIVITY',
    roomId: 1,
    otherLocation: null,
    officialTask: null,
    purpose: 'ใช้ในวิชา Software Engineering',
    items: [
      { materialId: 1, requestedQty: 2 },
      { materialId: 4, requestedQty: 1 },
    ],
  };
  const activityBody = {
    type: 'ROOM_ACTIVITY',
    roomId: null,
    otherLocation: 'ลานกิจกรรมหน้าคณะวิทยาศาสตร์ (งานวันวิทยาศาสตร์)',
    officialTask: null,
    purpose: null,
    items: [{ materialId: 14, requestedQty: 5 }],
  };
  const officialBody = {
    type: 'OFFICIAL',
    roomId: null,
    otherLocation: null,
    purpose: null,
    items: [{ materialId: 5, requestedQty: 10 }],
  };

  it('allows officers to update places (not on OFFICIAL), and uses the saved values in detail', async () => {
    const place = '/requisitions/1/location';
    const task = '/requisitions/2/location';
    const roomRecord = (await ctx.as('officer').get('/requisitions/1').expect(200)).body;
    const officialRecord = (await ctx.as('officer').get('/requisitions/2').expect(200)).body;
    expect(roomRecord.type).toBe('ROOM_ACTIVITY');
    expect(officialRecord.type).toBe('OFFICIAL');
    await ctx.as('requester1').patch(place, { roomId: 2 }).expect(403);
    await ctx.as('officer').patch(place, { roomId: 99999 }).expect(400);
    const updated = (
      await ctx.as('officer').patch(place, { otherLocation: 'ลานกิจกรรม' }).expect(200)
    ).body;
    expect(updated).toMatchObject({
      status: roomRecord.status,
      room: null,
      location: 'ลานกิจกรรม',
      items: roomRecord.items,
    });
    expect((await ctx.as('officer').get('/requisitions/1').expect(200)).body.location).toBe(
      'ลานกิจกรรม',
    );
    await ctx
      .as('officer')
      .patch(place, {
        roomId: roomRecord.room?.id ?? null,
        otherLocation: roomRecord.otherLocation,
      })
      .expect(200);
    const rejected = await ctx.as('officer').patch(task, { roomId: 2 }).expect(400);
    expect(rejected.body.error.details[0].field).toBe('type');
    expect((await ctx.as('officer').get('/requisitions/2').expect(200)).body.location).toBe(
      officialRecord.location,
    );
  });

  describe('POST /requisitions — 3 location variants (F1)', () => {
    it('requires a readable signature before creating a requisition or reserving stock', async () => {
      const before = await ctx.stockOf(1);
      const missing = await ctx.as('requester1').createRequisition(roomBody, null).expect(400);
      const invalid = await ctx.as('requester1').createRequisition(roomBody, Buffer.from('invalid')).expect(400);
      for (const res of [missing, invalid]) {
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
        expect(res.body.error.details[0].field).toBe('signature');
      }
      expect(await ctx.stockOf(1)).toEqual(before);
      expect(await ctx.prisma.requisitionRequesterSignature.count()).toBe(0);
    });

    it('room: 201, full Requisition, number REQ-YYYYMM-0002, available drops, balance unchanged', async () => {
      const before = await ctx.stockOf(1);
      const res = await ctx.as('requester1').createRequisition(roomBody).expect(201);
      const signature = await ctx.prisma.requisitionRequesterSignature.findUniqueOrThrow({
        where: { requisitionId: res.body.id },
      });
      expect(Buffer.from(signature.image).subarray(1, 4).toString()).toBe('PNG');
      expect(res.body).toEqual({
        id: 7,
        number: `${currentPrefix()}${currentPrefix() === 'REQ-202612-' ? '0002' : '0001'}`,
        requester: { id: 1, name: 'อ.สมชาย ใจดี' },
        type: 'ROOM_ACTIVITY',
        room: { id: 1, name: 'SC2-201' },
        otherLocation: null,
        officialTask: null,
        location: 'SC2-201',
        purpose: 'ใช้ในวิชา Software Engineering',
        status: 'PENDING',
        fundSource: null,
        requestedAt: expect.stringMatching(BANGKOK_ISO),
        acknowledgedAt: null,
        acknowledgedBy: null,
        preparedAt: null,
        preparedBy: null,
        cancelledAt: null,
        purchaseRequestId: null,
        fulfillmentMethod: 'PICKUP',
        delivery: null,
        receipt: {
          officerConfirmedAt: null,
          officerConfirmedBy: null,
          requesterConfirmedAt: null,
          receivedAt: null,
          pointsResult: null,
        },
        items: [
          {
            materialId: 1,
            materialCode: 'ST-001',
            materialName: 'ปากกาไวท์บอร์ด สีน้ำเงิน',
            model: 'Pilot WBMK-M',
            unit: 'ด้าม',
            requestedQty: 2,
            issuedQty: null,
          },
          {
            materialId: 4,
            materialCode: 'ST-004',
            materialName: 'แปรงลบกระดานไวท์บอร์ด',
            model: null,
            unit: 'อัน',
            requestedQty: 1,
            issuedQty: null,
          },
        ],
      });
      expect(await ctx.stockOf(1)).toEqual({
        balance: before.balance,
        available: before.available - 2,
      });
      expect(await ctx.stockOf(4)).toEqual({ balance: 8, available: 7 });
    });

    it('other location (activity): location = otherLocation', async () => {
      const res = await ctx.as('requester1').createRequisition(activityBody).expect(201);
      expect(res.body).toMatchObject({
        room: null,
        otherLocation: activityBody.otherLocation,
        officialTask: null,
        location: activityBody.otherLocation,
      });
      expect(res.body.number.startsWith(currentPrefix())).toBe(true);
    });

    it('official: no location is asked for; unrelated fields stored as null', async () => {
      const res = await ctx
        .as('requester2')
        .createRequisition({ ...officialBody, roomId: 2, otherLocation: 'ignored' })
        .expect(201);
      expect(res.body).toMatchObject({
        type: 'OFFICIAL',
        room: null,
        otherLocation: null,
        officialTask: null,
        location: '',
      });
    });

    it('numbers are sequential and unique within the month (BR-7)', async () => {
      const mine = await ctx.prisma.requisition.findMany({
        where: { number: { startsWith: currentPrefix() } },
        orderBy: { id: 'asc' },
      });
      const seqs = mine.map((r) => Number(r.number.slice(-4)));
      expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
      expect(new Set(seqs).size).toBe(seqs.length);
    });

    it('roomId wins when both roomId and otherLocation are sent (BR-3)', async () => {
      const res = await ctx
        .as('requester1')
        .createRequisition({
          ...roomBody,
          roomId: 2,
          otherLocation: 'ลาน',
          items: [{ materialId: 2, requestedQty: 1 }],
        })
        .expect(201);
      expect(res.body).toMatchObject({
        room: { id: 2, name: 'SC2-202' },
        otherLocation: null,
        location: 'SC2-202',
      });
    });
  });

  describe('POST /requisitions — 400 VALIDATION_ERROR', () => {
    const cases: [string, object, string][] = [
      [
        'ROOM_ACTIVITY without room or otherLocation',
        { ...roomBody, roomId: null },
        'otherLocation',
      ],
      [
        'ROOM_ACTIVITY with blank otherLocation',
        { ...activityBody, otherLocation: '   ' },
        'otherLocation',
      ],
      [
        'requestedQty 0',
        { ...roomBody, items: [{ materialId: 1, requestedQty: 0 }] },
        'items[0].requestedQty',
      ],
      [
        'requestedQty 1.5',
        { ...roomBody, items: [{ materialId: 1, requestedQty: 1.5 }] },
        'items[0].requestedQty',
      ],
      [
        'requestedQty negative',
        { ...roomBody, items: [{ materialId: 1, requestedQty: -3 }] },
        'items[0].requestedQty',
      ],
      ['empty items', { ...roomBody, items: [] }, 'items'],
      ['missing items', { type: 'OFFICIAL' }, 'items'],
      ['unknown type', { ...roomBody, type: 'PERSONAL' }, 'type'],
      [
        'duplicate material (BR-4)',
        {
          ...roomBody,
          items: [
            { materialId: 1, requestedQty: 1 },
            { materialId: 1, requestedQty: 1 },
          ],
        },
        'items[1].materialId',
      ],
      [
        'unknown material',
        { ...roomBody, items: [{ materialId: 999, requestedQty: 1 }] },
        'items[0].materialId',
      ],
      ['unknown room', { ...roomBody, roomId: 999 }, 'roomId'],
      [
        'otherLocation too long',
        { ...activityBody, otherLocation: 'x'.repeat(201) },
        'otherLocation',
      ],
    ];

    it.each(cases)('%s', async (_name, body, field) => {
      const res = await ctx.as('requester1').createRequisition(body).expect(400);
      expectError(res.body, 'VALIDATION_ERROR');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([{ field, message: expect.any(String) }]),
      );
    });

    it('contract message for a missing location', async () => {
      const res = await ctx
        .as('requester1')
        .createRequisition({ ...roomBody, roomId: null })
        .expect(400);
      expect(res.body.error.details).toEqual([
        { field: 'otherLocation', message: 'กรุณาเลือกสถานที่หรือระบุสถานที่จัดกิจกรรม' },
      ]);
    });

    it('nothing is saved on validation errors', async () => {
      const count = await ctx.prisma.requisition.count();
      await ctx
        .as('requester1')
        .createRequisition({ ...roomBody, roomId: 999 })
        .expect(400);
      expect(await ctx.prisma.requisition.count()).toBe(count);
    });
  });

  describe('POST /requisitions — 409 INSUFFICIENT_AVAILABLE (BR-5, BR-6)', () => {
    it('lists every short item with the latest available and saves nothing', async () => {
      const count = await ctx.prisma.requisition.count();
      const st004 = await ctx.stockOf(4);
      const res = await ctx
        .as('requester1')
        .createRequisition({
          ...roomBody,
          items: [
            { materialId: 4, requestedQty: st004.available + 1 },
            { materialId: 3, requestedQty: 1 },
            { materialId: 5, requestedQty: 1 },
          ],
        })
        .expect(409);
      expect(res.body).toEqual({
        error: {
          code: 'INSUFFICIENT_AVAILABLE',
          message: 'มีวัสดุบางรายการที่ยอดที่เบิกได้ไม่พอ กรุณาปรับจำนวน',
          items: [
            {
              materialId: 4,
              materialName: 'แปรงลบกระดานไวท์บอร์ด',
              requestedQty: st004.available + 1,
              available: st004.available,
            },
            { materialId: 3, materialName: 'กระดาษ A4 80 แกรม', requestedQty: 1, available: 0 },
          ],
        },
      });
      expect(await ctx.prisma.requisition.count()).toBe(count);
      expect((await ctx.stockOf(5)).available).toBe(90); // official requisition above reserved 10
    });

    it('race for the last flash drive (IT-003): exactly one wins, the other gets 409 with available 0', async () => {
      const body = { ...officialBody, items: [{ materialId: 12, requestedQty: 1 }] };
      const [a, b] = await Promise.all([
        ctx.as('requester1').createRequisition(body),
        ctx.as('requester2').createRequisition(body),
      ]);
      expect([a.status, b.status].sort()).toEqual([201, 409]);
      const loser = a.status === 409 ? a : b;
      expect(loser.body.error.items).toEqual([
        { materialId: 12, materialName: 'แฟลชไดรฟ์', requestedQty: 1, available: 0 },
      ]);
      expect(await ctx.stockOf(12)).toEqual({ balance: 1, available: 0 });
    });
  });

  describe('lists and detail', () => {
    it('GET /requisitions/mine — own only, newest first, RequisitionSummary shape', async () => {
      const res = await ctx.as('requester2').get('/requisitions/mine').expect(200);
      expect(res.body.page).toBe(1);
      expect(res.body.pageSize).toBe(20);
      expect(res.body.items.every((r: { requester: { id: number } }) => r.requester.id === 2)).toBe(
        true,
      );
      const times = res.body.items.map((r: { requestedAt: string }) => Date.parse(r.requestedAt));
      expect(times).toEqual([...times].sort((x: number, y: number) => y - x));
      const seeded6 = res.body.items.find((r: { id: number }) => r.id === 6);
      expect(seeded6).toEqual({
        id: 6,
        number: 'REQ-202612-0001',
        requester: { id: 2, name: 'อ.สมหญิง รักเรียน' },
        type: 'ROOM_ACTIVITY',
        location: 'SC2-305',
        status: 'PENDING',
        requestedAt: '2026-12-02T09:15:00+07:00',
        acknowledgedAt: null,
        itemCount: 1,
        fulfillmentMethod: 'PICKUP',
        deliveryDate: null,
        officerConfirmedReceipt: false,
        requesterConfirmedReceipt: false,
      });
    });

    it('GET /requisitions (officer) — PENDING first, then newest first', async () => {
      const res = await ctx.as('officer').get('/requisitions?pageSize=100').expect(200);
      const items = res.body.items as { status: string; requestedAt: string }[];
      const firstNonPending = items.findIndex((r) => r.status !== 'PENDING');
      expect(items.slice(firstNonPending).every((r) => r.status !== 'PENDING')).toBe(true);
      const pendingTimes = items.slice(0, firstNonPending).map((r) => Date.parse(r.requestedAt));
      expect(pendingTimes).toEqual([...pendingTimes].sort((x, y) => y - x));
      expect(res.body.total).toBe(items.length);
    });

    it('filters: month, requester, location, number, status (AND)', async () => {
      const oct = await ctx.as('officer').get('/requisitions?month=2026-10').expect(200);
      expect(oct.body.items.map((r: { number: string }) => r.number).sort()).toEqual([
        'REQ-202610-0001',
        'REQ-202610-0002',
      ]);

      const byName = await ctx
        .as('officer')
        .get(`/requisitions?requester=${encodeURIComponent('สมหญิง')}&month=2026-11`)
        .expect(200);
      expect(byName.body.items.map((r: { id: number }) => r.id)).toEqual([4]);

      const byLocation = await ctx
        .as('officer')
        .get(`/requisitions?location=${encodeURIComponent('ลานกิจกรรม')}&status=PREPARED`)
        .expect(200);
      expect(byLocation.body.items.map((r: { id: number }) => r.id)).toEqual([5]);

      const byRoom = await ctx.as('officer').get('/requisitions?location=sc2-305').expect(200);
      expect(byRoom.body.items.map((r: { id: number }) => r.id).sort()).toEqual([4, 6]);

      const byNumber = await ctx.as('officer').get('/requisitions?number=202611').expect(200);
      expect(byNumber.body.total).toBe(3);

      const pending = await ctx.as('officer').get('/requisitions?status=PENDING').expect(200);
      expect(pending.body.items.every((r: { status: string }) => r.status === 'PENDING')).toBe(
        true,
      );
    });

    it.each(['month=2026-13', 'month=12-2026', 'status=DONE', 'page=0'])(
      'invalid filter %s -> 400',
      async (q) => {
        expectError(
          (await ctx.as('officer').get(`/requisitions?${q}`).expect(400)).body,
          'VALIDATION_ERROR',
        );
      },
    );

    it('GET /requisitions/{id}: owner and officer see it; another requester gets 404 (BR-9)', async () => {
      await ctx.as('requester2').get('/requisitions/6').expect(200);
      await ctx.as('officer').get('/requisitions/6').expect(200);
      const res = await ctx.as('requester1').get('/requisitions/6').expect(404);
      expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'ไม่พบข้อมูล' } });
    });
  });

  describe('acknowledge / prepare (F4, BR-11, BR-13)', () => {
    it('400 when issuedQty is missing an item, exceeds requestedQty, or names a foreign material', async () => {
      // requisition 7 = ST-001 x2 + ST-004 x1
      for (const items of [
        [{ materialId: 1, issuedQty: 2 }],
        [
          { materialId: 1, issuedQty: 3 },
          { materialId: 4, issuedQty: 1 },
        ],
        [
          { materialId: 1, issuedQty: 2 },
          { materialId: 4, issuedQty: 1 },
          { materialId: 5, issuedQty: 1 },
        ],
        [
          { materialId: 1, issuedQty: -1 },
          { materialId: 4, issuedQty: 1 },
        ],
      ]) {
        const res = await ctx
          .as('officer')
          .post('/requisitions/7/acknowledge', { fundSource: 'STATE_BUDGET', items })
          .expect(400);
        expectError(res.body, 'VALIDATION_ERROR');
      }
      await ctx.as('officer').post('/requisitions/7/acknowledge', {}).expect(400);
      const noFund = await ctx
        .as('officer')
        .post('/requisitions/7/acknowledge', {
          items: [
            { materialId: 1, issuedQty: 1 },
            { materialId: 4, issuedQty: 1 },
          ],
        })
        .expect(400);
      expect(noFund.body.error.details.map((d: { field: string }) => d.field)).toEqual(['fundSource']);
      expect((await ctx.as('officer').get('/requisitions/7').expect(200)).body.status).toBe(
        'PENDING',
      );
    });

    it('acknowledging seed requisition 6: ST-001 balance 30 -> 28, available unchanged', async () => {
      const before = await ctx.stockOf(1);
      const res = await ctx
        .as('officer')
        .post('/requisitions/6/acknowledge', {
          fundSource: 'STATE_BUDGET',
          items: [{ materialId: 1, issuedQty: 2 }],
        })
        .expect(200);
      expect(res.body).toMatchObject({
        id: 6,
        status: 'ACKNOWLEDGED',
        acknowledgedAt: expect.stringMatching(BANGKOK_ISO),
        acknowledgedBy: { id: 3, name: 'คุณมานี มีของ' },
        preparedAt: null,
        items: [{ materialId: 1, requestedQty: 2, issuedQty: 2 }],
      });
      expect(await ctx.stockOf(1)).toEqual({
        balance: before.balance - 2,
        available: before.available,
      });
    });

    it('acknowledging twice -> 409 INVALID_STATUS_TRANSITION', async () => {
      const res = await ctx
        .as('officer')
        .post('/requisitions/6/acknowledge', {
          fundSource: 'STATE_BUDGET',
          items: [{ materialId: 1, issuedQty: 2 }],
        })
        .expect(409);
      expectError(res.body, 'INVALID_STATUS_TRANSITION');
    });

    it('partial issue: the difference goes back to available', async () => {
      // requisition 7: ST-001 x2 (issue 1) + ST-004 x1 (issue 0)
      const st001 = await ctx.stockOf(1);
      const st004 = await ctx.stockOf(4);
      const res = await ctx
        .as('officer')
        .post('/requisitions/7/acknowledge', {
          fundSource: 'STATE_BUDGET',
          items: [
            { materialId: 4, issuedQty: 0 },
            { materialId: 1, issuedQty: 1 },
          ],
        })
        .expect(200);
      expect(res.body.items.map((i: { issuedQty: number }) => i.issuedQty)).toEqual([1, 0]);
      expect(await ctx.stockOf(1)).toEqual({
        balance: st001.balance - 1,
        available: st001.available + 1,
      });
      expect(await ctx.stockOf(4)).toEqual({
        balance: st004.balance,
        available: st004.available + 1,
      });
    });

    it('prepare: PENDING -> 409; ACKNOWLEDGED -> PREPARED without touching stock; again -> 409', async () => {
      const pending = (await ctx.as('officer').get('/requisitions?status=PENDING').expect(200)).body
        .items[0];
      expectError(
        (await ctx.as('officer').post(`/requisitions/${pending.id}/prepare`).expect(409)).body,
        'INVALID_STATUS_TRANSITION',
      );

      const before = await ctx.stockOf(1);
      const res = await ctx.as('officer').post('/requisitions/6/prepare').expect(200);
      expect(res.body).toMatchObject({
        status: 'PREPARED',
        preparedAt: expect.stringMatching(BANGKOK_ISO),
        preparedBy: { id: 3, name: 'คุณมานี มีของ' },
      });
      expect(await ctx.stockOf(1)).toEqual(before);
      expectError(
        (await ctx.as('officer').post('/requisitions/6/prepare').expect(409)).body,
        'INVALID_STATUS_TRANSITION',
      );
    });

    it('acknowledge / prepare on unknown id -> 404', async () => {
      await ctx
        .as('officer')
        .post('/requisitions/9999/acknowledge', {
          fundSource: 'STATE_BUDGET',
          items: [{ materialId: 1, issuedQty: 1 }],
        })
        .expect(404);
      await ctx.as('officer').post('/requisitions/9999/prepare').expect(404);
    });

    it('two simultaneous acknowledgements of the same requisition: one 200, one 409', async () => {
      const created = await ctx
        .as('requester1')
        .createRequisition({ ...officialBody, items: [{ materialId: 10, requestedQty: 2 }] })
        .expect(201);
      const ack = () =>
        ctx.as('officer').post(`/requisitions/${created.body.id}/acknowledge`, {
          fundSource: 'STATE_BUDGET',
          items: [{ materialId: 10, issuedQty: 2 }],
        });
      const results = await Promise.all([ack(), ack()]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await ctx.stockOf(10)).toEqual({ balance: 22, available: 22 });
    });

    it('cancel racing acknowledge: exactly one wins', async () => {
      const created = await ctx
        .as('requester1')
        .createRequisition({ ...officialBody, items: [{ materialId: 10, requestedQty: 1 }] })
        .expect(201);
      const [c, a] = await Promise.all([
        ctx.as('requester1').post(`/requisitions/${created.body.id}/cancel`),
        ctx.as('officer').post(`/requisitions/${created.body.id}/acknowledge`, {
          fundSource: 'STATE_BUDGET',
          items: [{ materialId: 10, issuedQty: 1 }],
        }),
      ]);
      expect([c.status, a.status].sort()).toEqual([200, 409]);
      const final = (await ctx.as('officer').get(`/requisitions/${created.body.id}`).expect(200))
        .body;
      expect(final.status).toBe(c.status === 200 ? 'CANCELLED' : 'ACKNOWLEDGED');
    });
  });

  describe('cancel (F5, BR-12)', () => {
    it('owner cancels a PENDING requisition: available restored, balance unchanged', async () => {
      const before = await ctx.stockOf(13);
      const created = await ctx
        .as('requester1')
        .createRequisition({ ...officialBody, items: [{ materialId: 13, requestedQty: 3 }] })
        .expect(201);
      expect(await ctx.stockOf(13)).toEqual({
        balance: before.balance,
        available: before.available - 3,
      });

      const res = await ctx
        .as('requester1')
        .post(`/requisitions/${created.body.id}/cancel`)
        .expect(200);
      expect(res.body).toMatchObject({
        status: 'CANCELLED',
        cancelledAt: expect.stringMatching(BANGKOK_ISO),
      });
      expect(await ctx.stockOf(13)).toEqual(before);

      expectError(
        (await ctx.as('requester1').post(`/requisitions/${created.body.id}/cancel`).expect(409))
          .body,
        'INVALID_STATUS_TRANSITION',
      );
      expectError(
        (
          await ctx
            .as('officer')
            .post(`/requisitions/${created.body.id}/acknowledge`, {
              fundSource: 'STATE_BUDGET',
              items: [{ materialId: 13, issuedQty: 3 }],
            })
            .expect(409)
        ).body,
        'INVALID_STATUS_TRANSITION',
      );
    });

    it('cancelling an acknowledged requisition -> 409 with the contract message', async () => {
      const res = await ctx.as('requester1').post('/requisitions/7/cancel').expect(409);
      expect(res.body).toEqual({
        error: {
          code: 'INVALID_STATUS_TRANSITION',
          message: 'ไม่สามารถยกเลิกได้ เนื่องจากเจ้าหน้าที่พัสดุรับทราบใบเบิกนี้แล้ว',
        },
      });
    });

    it("cancelling someone else's requisition -> 404", async () => {
      const created = await ctx
        .as('requester2')
        .createRequisition({ ...officialBody, items: [{ materialId: 11, requestedQty: 1 }] })
        .expect(201);
      expectError(
        (await ctx.as('requester1').post(`/requisitions/${created.body.id}/cancel`).expect(404))
          .body,
        'NOT_FOUND',
      );
      await ctx.as('requester2').post(`/requisitions/${created.body.id}/cancel`).expect(200);
    });
  });
});
