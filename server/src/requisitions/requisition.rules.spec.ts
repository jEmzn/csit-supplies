import { AppException } from '../common/errors/app.exception';
import {
  displayLocation,
  PICKUP_DELIVERY,
  resolveDelivery,
  resolveLocation,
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
    date: '2026-12-25',
    slot: 'MORNING' as const,
    handoverPreference: 'LEAVE_ALLOWED' as const,
    note: 'โทรก่อนถึง',
  };

  it('PICKUP nulls every delivery column even when details are sent', () => {
    expect(resolveDelivery('PICKUP', input, 'ROOM_ACTIVITY')).toEqual(PICKUP_DELIVERY);
    expect(resolveDelivery('PICKUP', input, 'OFFICIAL')).toEqual(PICKUP_DELIVERY);
  });

  it('DELIVERY of a ROOM_ACTIVITY requisition keeps the date / slot / handover / note', () => {
    expect(resolveDelivery('DELIVERY', input, 'ROOM_ACTIVITY')).toEqual({
      fulfillmentMethod: 'DELIVERY',
      deliveryDate: '2026-12-25',
      deliverySlot: 'MORNING',
      handoverPreference: 'LEAVE_ALLOWED',
      deliveryNote: 'โทรก่อนถึง',
    });
  });

  it('OFFICIAL has no usage place, so it cannot be delivered', () => {
    expect(fieldOf(() => resolveDelivery('DELIVERY', input, 'OFFICIAL'))?.field).toBe(
      'fulfillmentMethod',
    );
  });

  it('DELIVERY without details is rejected', () => {
    expect(fieldOf(() => resolveDelivery('DELIVERY', null, 'ROOM_ACTIVITY'))?.field).toBe(
      'delivery',
    );
  });
});
