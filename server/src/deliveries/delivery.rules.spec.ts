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

  describe('delivery evidence (BR-D7)', () => {
    it('DROP_OFF needs exactly 1 photo', () => {
      expect(() =>
        validateDeliveryEvidence({ handoverMethod: 'DROP_OFF', photoCount: 1 }),
      ).not.toThrow();
      for (const photoCount of [0, 2]) {
        const e = errorOf(() => validateDeliveryEvidence({ handoverMethod: 'DROP_OFF', photoCount }));
        expect(e?.code).toBe('VALIDATION_ERROR');
        expect(e?.details?.map((d) => d.field)).toEqual(['photos']);
      }
    });

    it('HAND_OVER takes no photo', () => {
      expect(() =>
        validateDeliveryEvidence({ handoverMethod: 'HAND_OVER', photoCount: 0 }),
      ).not.toThrow();
      expect(
        errorOf(() => validateDeliveryEvidence({ handoverMethod: 'HAND_OVER', photoCount: 1 }))
          ?.details?.[0].field,
      ).toBe('photos');
    });
  });
});
