import { AppException } from '../common/errors/app.exception';
import {
  displayDeliveryLocation,
  displayLocation,
  PICKUP_DELIVERY,
  resolveDelivery,
  resolveLocation,
  revisedDeliveryArrival,
  validateAcknowledgeItems,
} from './requisition.rules';

const fieldOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as AppException).body.error.details?.[0];
  }
  return undefined;
};

describe('BR-3 resolveLocation', () => {
  it('ROOM_ACTIVITY with a room keeps roomId and nulls the rest', () => {
    expect(resolveLocation({ type: 'ROOM_ACTIVITY', roomId: 1, otherLocation: null })).toEqual({
      roomId: 1,
      otherLocation: null,
      officialTask: null,
    });
  });

  it('roomId wins when both roomId and otherLocation are sent', () => {
    expect(
      resolveLocation({
        type: 'ROOM_ACTIVITY',
        roomId: 2,
        otherLocation: 'ลาน',
      }).roomId,
    ).toBe(2);
  });

  it('ROOM_ACTIVITY with otherLocation only', () => {
    expect(
      resolveLocation({
        type: 'ROOM_ACTIVITY',
        roomId: null,
        otherLocation: 'ลานกิจกรรม',
      }),
    ).toEqual({ roomId: null, otherLocation: 'ลานกิจกรรม', officialTask: null });
  });

  it('ROOM_ACTIVITY with neither -> 400 on otherLocation', () => {
    expect(
      fieldOf(() =>
        resolveLocation({
          type: 'ROOM_ACTIVITY',
          roomId: null,
          otherLocation: null,
        }),
      ),
    ).toEqual({ field: 'otherLocation', message: 'กรุณาเลือกสถานที่หรือระบุสถานที่จัดกิจกรรม' });
  });

  it('OFFICIAL needs no location and ignores room fields', () => {
    expect(resolveLocation({ type: 'OFFICIAL', roomId: 3, otherLocation: 'x' })).toEqual({
      roomId: null,
      otherLocation: null,
      officialTask: null,
    });
  });
});

describe('revised delivery arrival', () => {
  const estimate = '2026-12-28T00:13:00+07:00';
  const at = (minute: string) => new Date(`2026-12-28T00:${minute}+07:00`);
  const waiting = { status: 'ACKNOWLEDGED' as const, outForDeliveryAt: null };

  it('adds five minutes when waiting within three minutes of the ETA and again if still waiting', () => {
    expect(revisedDeliveryArrival(estimate, waiting, at('09:59'))).toBeNull();
    expect(revisedDeliveryArrival(estimate, waiting, at('10:00'))).toBe('2026-12-28T00:18:00+07:00');
    expect(revisedDeliveryArrival(estimate, waiting, at('14:59'))).toBe('2026-12-28T00:18:00+07:00');
    expect(revisedDeliveryArrival(estimate, waiting, at('15:00'))).toBe('2026-12-28T00:23:00+07:00');
  });

  it('keeps the ETA already shown at dispatch and extends again only when it expires in transit', () => {
    const onTime = { status: 'OUT_FOR_DELIVERY' as const, outForDeliveryAt: at('08:00') };
    expect(revisedDeliveryArrival(estimate, onTime, at('12:59'))).toBeNull();
    expect(revisedDeliveryArrival(estimate, onTime, at('13:00'))).toBe('2026-12-28T00:18:00+07:00');

    const late = { ...onTime, outForDeliveryAt: at('11:00') };
    expect(revisedDeliveryArrival(estimate, late, at('11:00'))).toBe('2026-12-28T00:18:00+07:00');
    expect(revisedDeliveryArrival(estimate, late, at('17:59'))).toBe('2026-12-28T00:18:00+07:00');
    expect(revisedDeliveryArrival(estimate, late, at('18:00'))).toBe('2026-12-28T00:23:00+07:00');
  });

  it('skips terminal deliveries and deliveries without an initial ETA', () => {
    expect(revisedDeliveryArrival(null, waiting, at('20:00'))).toBeNull();
    expect(revisedDeliveryArrival(estimate, { ...waiting, status: 'DELIVERED' }, at('20:00'))).toBeNull();
    expect(revisedDeliveryArrival(estimate, { ...waiting, status: 'CANCELLED' }, at('20:00'))).toBeNull();
  });
});

describe('displayLocation', () => {
  it('room name ?? otherLocation, empty when neither (OFFICIAL)', () => {
    expect(displayLocation({ room: { name: 'SC2-201' }, otherLocation: null })).toBe('SC2-201');
    expect(displayLocation({ room: null, otherLocation: 'ลาน' })).toBe('ลาน');
    expect(displayLocation({ room: null, otherLocation: null })).toBe('');
  });
});

describe('BR-11 validateAcknowledgeItems', () => {
  const items = [
    { materialId: 1, requestedQty: 2, materialName: 'ปากกา' },
    { materialId: 4, requestedQty: 1, materialName: 'แปรง' },
  ];

  it('accepts every item with 0 ≤ issuedQty ≤ requestedQty', () => {
    expect(
      validateAcknowledgeItems(items, [
        { materialId: 1, issuedQty: 0 },
        { materialId: 4, issuedQty: 1 },
      ]),
    ).toEqual([]);
  });

  it('rejects issuedQty above requestedQty', () => {
    expect(
      validateAcknowledgeItems(items, [
        { materialId: 1, issuedQty: 3 },
        { materialId: 4, issuedQty: 1 },
      ]),
    ).toEqual([{ field: 'items[0].issuedQty', message: 'จำนวนที่จ่ายจริงต้องอยู่ระหว่าง 0 ถึง 2' }]);
  });

  it('rejects missing items', () => {
    const errors = validateAcknowledgeItems(items, [{ materialId: 1, issuedQty: 2 }]);
    expect(errors).toHaveLength(1);
    expect(errors[0].field).toBe('items');
    expect(errors[0].message).toContain('แปรง');
  });

  it('rejects extra and duplicate items', () => {
    const errors = validateAcknowledgeItems(items, [
      { materialId: 1, issuedQty: 2 },
      { materialId: 1, issuedQty: 2 },
      { materialId: 4, issuedQty: 1 },
      { materialId: 9, issuedQty: 1 },
    ]);
    expect(errors.map((e) => e.field)).toEqual(['items[1].materialId', 'items[3].materialId']);
  });
});

describe('resolveDelivery (UC-03 delivery extension)', () => {
  const input = {
    roomId: null,
    otherLocation: 'ห้องพักอาจารย์ ชั้น 3',
    date: '2026-12-25',
    slot: 'MORNING' as const,
    handoverMethod: 'DROP_OFF' as const,
    note: 'โทรก่อนถึง',
  };

  it('PICKUP nulls every delivery column even when details are sent', () => {
    expect(resolveDelivery('PICKUP', input)).toEqual(PICKUP_DELIVERY);
  });

  it('DELIVERY with a typed place', () => {
    expect(resolveDelivery('DELIVERY', input)).toEqual({
      fulfillmentMethod: 'DELIVERY',
      deliveryRoomId: null,
      deliveryOtherLocation: 'ห้องพักอาจารย์ ชั้น 3',
      deliveryDate: '2026-12-25',
      deliverySlot: 'MORNING',
      deliveryStartTime: null,
      deliveryEndTime: null,
      deliveryDurationMinutes: null,
      handoverMethod: 'DROP_OFF',
      deliveryNote: 'โทรก่อนถึง',
    });
  });

  it('roomId wins over the typed place', () => {
    const r = resolveDelivery('DELIVERY', { ...input, roomId: 3 });
    expect(r).toMatchObject({ deliveryRoomId: 3, deliveryOtherLocation: null });
  });

  it('DELIVERY without a place or without details is rejected', () => {
    expect(fieldOf(() => resolveDelivery('DELIVERY', { ...input, otherLocation: null }))).toEqual({
      field: 'delivery.otherLocation',
      message: 'กรุณาเลือกห้องหรือระบุสถานที่จัดส่ง',
    });
    expect(fieldOf(() => resolveDelivery('DELIVERY', null))?.field).toBe('delivery');
  });

  it('displays the room name before the typed place', () => {
    expect(
      displayDeliveryLocation({ deliveryRoom: { name: 'SC2-201' }, deliveryOtherLocation: null }),
    ).toBe('SC2-201');
    expect(displayDeliveryLocation({ deliveryRoom: null, deliveryOtherLocation: 'ลาน' })).toBe(
      'ลาน',
    );
  });
});
