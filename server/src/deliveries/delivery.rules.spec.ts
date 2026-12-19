import { AppException } from '../common/errors/app.exception';
import {
  assertDeliveryDateReached,
  compareDeliveryJobs,
  deliveryDue,
  validateDeliveryEvidence,
} from './delivery.rules';

const errorOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as AppException).body.error;
  }
  return undefined;
};

describe('delivery rules (UC-10)', () => {
  it('groups the queue by wanted date against today', () => {
    expect(deliveryDue('2026-12-18', '2026-12-19')).toBe('OVERDUE');
    expect(deliveryDue('2026-12-19', '2026-12-19')).toBe('TODAY');
    expect(deliveryDue('2026-12-20', '2026-12-19')).toBe('UPCOMING');
  });

  it('orders jobs by date, then morning → afternoon → any, then prepared first', () => {
    const job = (
      id: number,
      deliveryDate: string,
      deliverySlot: 'MORNING' | 'AFTERNOON' | 'ANY',
      h = 8,
    ) => ({
      id,
      deliveryDate,
      deliverySlot,
      preparedAt: new Date(Date.UTC(2026, 11, 1, h)),
    });
    const jobs = [
      job(1, '2026-12-21', 'MORNING'),
      job(2, '2026-12-20', 'ANY'),
      job(3, '2026-12-20', 'MORNING', 10),
      job(4, '2026-12-20', 'AFTERNOON'),
      job(5, '2026-12-20', 'MORNING', 9),
    ];
    expect(jobs.sort(compareDeliveryJobs).map((j) => j.id)).toEqual([5, 3, 4, 2, 1]);
  });

  it('refuses to start before the wanted date (409), allows on or after it', () => {
    expect(errorOf(() => assertDeliveryDateReached('2026-12-20', '2026-12-19'))?.code).toBe(
      'INVALID_STATUS_TRANSITION',
    );
    expect(() => assertDeliveryDateReached('2026-12-19', '2026-12-19')).not.toThrow();
    expect(() => assertDeliveryDateReached('2026-12-18', '2026-12-19')).not.toThrow();
  });

  describe('delivery evidence', () => {
    const base = {
      handoverResult: 'LEFT_AT_SPOT' as const,
      handoverPreference: 'LEAVE_ALLOWED' as const,
      dropSpot: 'โต๊ะหน้าห้อง',
      photoCount: 1,
    };

    it('accepts 1–3 photos + drop spot when leaving is allowed', () => {
      expect(() => validateDeliveryEvidence(base)).not.toThrow();
      expect(() => validateDeliveryEvidence({ ...base, photoCount: 3 })).not.toThrow();
    });

    it('LEFT_AT_SPOT without permission -> 409', () => {
      const e = errorOf(() =>
        validateDeliveryEvidence({ ...base, handoverPreference: 'HAND_ONLY' }),
      );
      expect(e?.code).toBe('INVALID_STATUS_TRANSITION');
    });

    it('LEFT_AT_SPOT without photo / drop spot, or more than 3 photos -> 400 per field', () => {
      expect(
        errorOf(() =>
          validateDeliveryEvidence({ ...base, photoCount: 0, dropSpot: null }),
        )?.details?.map((d) => d.field),
      ).toEqual(['photos', 'dropSpot']);
      expect(
        errorOf(() => validateDeliveryEvidence({ ...base, photoCount: 4 }))?.details?.[0].field,
      ).toBe('photos');
    });

    it('HANDED needs no photo, even when the requester chose hand-only', () => {
      expect(() =>
        validateDeliveryEvidence({
          handoverResult: 'HANDED',
          handoverPreference: 'HAND_ONLY',
          dropSpot: null,
          photoCount: 0,
        }),
      ).not.toThrow();
    });
  });
});
