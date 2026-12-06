import { AppException } from '../common/errors/app.exception';
import { bangkokDate } from '../common/time/bangkok';
import { resolveReceivedAt } from './received-at';

describe('resolveReceivedAt (BR-14)', () => {
  const now = bangkokDate(2026, 12, 6, 11, 0);

  it('null / absent = now', () => {
    expect(resolveReceivedAt(null, now)).toBe(now);
    expect(resolveReceivedAt(undefined, now)).toBe(now);
  });

  it('accepts a past datetime with offset', () => {
    expect(resolveReceivedAt('2026-12-05T10:00:00+07:00', now).toISOString()).toBe(
      '2026-12-05T03:00:00.000Z',
    );
  });

  it('a datetime without offset is Bangkok time', () => {
    expect(resolveReceivedAt('2026-12-06T09:00', now).toISOString()).toBe(
      '2026-12-06T02:00:00.000Z',
    );
  });

  it("date-only of today means now; a past date is that day's start", () => {
    expect(resolveReceivedAt('2026-12-06', now)).toBe(now);
    expect(resolveReceivedAt('2026-12-01', now).toISOString()).toBe('2026-11-30T17:00:00.000Z');
  });

  it.each(['2026-12-07', '2026-12-06T12:00:00+07:00', '2027-01-01T00:00:00Z'])(
    'future %s -> 400',
    (v) => {
      expect(() => resolveReceivedAt(v, now)).toThrow(AppException);
      try {
        resolveReceivedAt(v, now);
      } catch (e) {
        expect((e as AppException).body.error.details).toEqual([
          { field: 'receivedAt', message: 'วันที่รับเข้าต้องไม่เป็นวันในอนาคต' },
        ]);
      }
    },
  );

  it('tolerates small client clock skew', () => {
    const slightlyAhead = new Date(now.getTime() + 30_000).toISOString();
    expect(resolveReceivedAt(slightlyAhead, now)).toBe(now);
  });

  it('rejects garbage', () => {
    expect(() => resolveReceivedAt('yesterday', now)).toThrow('ข้อมูลไม่ถูกต้อง');
  });
});
