import { createRequisitionSchema, listRequisitionsSchema } from './requisition.schemas';
import { zodIssuesToDetails } from '../common/validation/zod-validation.pipe';
import { bangkokDateString } from '../common/time/bangkok';

const details = (input: unknown) => {
  const r = createRequisitionSchema.safeParse(input);
  return r.success ? [] : zodIssuesToDetails(r.error);
};

describe('createRequisitionSchema (stage-1 validation)', () => {
  const valid = { type: 'ROOM_ACTIVITY', roomId: 1, items: [{ materialId: 1, requestedQty: 2 }] };

  it('accepts a valid body and normalises empty optional text to null', () => {
    const r = createRequisitionSchema.parse({ ...valid, purpose: '  ', otherLocation: '' });
    expect(r.purpose).toBeNull();
    expect(r.otherLocation).toBeNull();
  });

  it.each([0, -1, 1.5, '2', null])('BR-2: requestedQty %p is rejected', (qty) => {
    expect(details({ ...valid, items: [{ materialId: 1, requestedQty: qty }] })).toEqual([
      { field: 'items[0].requestedQty', message: 'จำนวนต้องเป็นจำนวนเต็มบวก' },
    ]);
  });

  it('BR-4: duplicate material in one requisition', () => {
    const d = details({
      ...valid,
      items: [
        { materialId: 1, requestedQty: 1 },
        { materialId: 1, requestedQty: 2 },
      ],
    });
    expect(d.map((x) => x.field)).toEqual(['items[1].materialId']);
  });

  it('items must not be empty; type must be in the enum', () => {
    expect(details({ type: 'ROOM_ACTIVITY', items: [] }).map((d) => d.field)).toEqual(['items']);
    expect(details({ ...valid, type: 'OTHER' }).map((d) => d.field)).toEqual(['type']);
  });

  it('max lengths', () => {
    expect(details({ ...valid, otherLocation: 'x'.repeat(201) }).map((d) => d.field)).toEqual([
      'otherLocation',
    ]);
    expect(details({ ...valid, purpose: 'x'.repeat(501) }).map((d) => d.field)).toEqual([
      'purpose',
    ]);
  });
});

describe('listRequisitionsSchema', () => {
  it('validates month format and defaults pagination', () => {
    expect(listRequisitionsSchema.parse({ month: '2026-12' })).toMatchObject({
      month: '2026-12',
      page: 1,
      pageSize: 20,
    });
    expect(listRequisitionsSchema.safeParse({ month: '2026-13' }).success).toBe(false);
    expect(listRequisitionsSchema.safeParse({ status: 'DONE' }).success).toBe(false);
    expect(listRequisitionsSchema.safeParse({ pageSize: '101' }).success).toBe(false);
  });
});

describe('createRequisitionSchema delivery fields', () => {
  const base = { type: 'OFFICIAL', items: [{ materialId: 1, requestedQty: 1 }] };
  const shift = (days: number) => bangkokDateString(new Date(Date.now() + days * 86_400_000));
  const delivery = {
    otherLocation: 'ห้องพักอาจารย์',
    date: shift(1),
    slot: 'ANY',
    handoverPreference: 'HAND_ONLY',
  };

  it('defaults to PICKUP', () => {
    expect(createRequisitionSchema.parse(base).fulfillmentMethod).toBe('PICKUP');
  });

  it('DELIVERY needs delivery details', () => {
    expect(details({ ...base, fulfillmentMethod: 'DELIVERY' }).map((d) => d.field)).toEqual([
      'delivery',
    ]);
  });

  it('accepts today and rejects past / malformed dates and missing choices', () => {
    const fields = (d: object) =>
      details({ ...base, fulfillmentMethod: 'DELIVERY', delivery: { ...delivery, ...d } }).map(
        (x) => x.field,
      );
    expect(fields({ date: bangkokDateString(new Date()) })).toEqual([]);
    expect(fields({ date: shift(-1) })).toEqual(['delivery.date']);
    expect(fields({ date: '2026-02-30' })).toEqual(['delivery.date']);
    expect(fields({ slot: 'NIGHT' })).toEqual(['delivery.slot']);
    expect(fields({ handoverPreference: undefined })).toEqual(['delivery.handoverPreference']);
  });
});
