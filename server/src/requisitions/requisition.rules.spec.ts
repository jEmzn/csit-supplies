import { AppException } from '../common/errors/app.exception';
import { displayLocation, resolveLocation, validateAcknowledgeItems } from './requisition.rules';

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
    expect(
      resolveLocation({ type: 'ROOM_ACTIVITY', roomId: 1, otherLocation: null, officialTask: 'x' }),
    ).toEqual({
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
        officialTask: null,
      }).roomId,
    ).toBe(2);
  });

  it('ROOM_ACTIVITY with otherLocation only', () => {
    expect(
      resolveLocation({
        type: 'ROOM_ACTIVITY',
        roomId: null,
        otherLocation: 'ลานกิจกรรม',
        officialTask: null,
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
          officialTask: null,
        }),
      ),
    ).toEqual({ field: 'otherLocation', message: 'กรุณาเลือกสถานที่หรือระบุสถานที่จัดกิจกรรม' });
  });

  it('OFFICIAL requires officialTask and ignores room fields', () => {
    expect(
      resolveLocation({
        type: 'OFFICIAL',
        roomId: 3,
        otherLocation: 'x',
        officialTask: 'งานประชุม',
      }),
    ).toEqual({
      roomId: null,
      otherLocation: null,
      officialTask: 'งานประชุม',
    });
    expect(
      fieldOf(() =>
        resolveLocation({
          type: 'OFFICIAL',
          roomId: null,
          otherLocation: null,
          officialTask: null,
        }),
      )?.field,
    ).toBe('officialTask');
  });
});

describe('displayLocation', () => {
  it('room name ?? otherLocation ?? officialTask', () => {
    expect(
      displayLocation({ room: { name: 'SC2-201' }, otherLocation: null, officialTask: null }),
    ).toBe('SC2-201');
    expect(displayLocation({ room: null, otherLocation: 'ลาน', officialTask: null })).toBe('ลาน');
    expect(displayLocation({ room: null, otherLocation: null, officialTask: 'งาน' })).toBe('งาน');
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
