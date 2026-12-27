import { bangkokDate, bangkokDateString } from '../common/time/bangkok';
import { pickupPointsResult } from './points.rules';

describe('pickupPointsResult (BR-P1, BR-P4)', () => {
  const four = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'];

  it.each([
    ['first pickup', true, '2026-11-02', [], 'AWARDED'],
    ['second on the same day', true, '2026-11-02', ['2026-11-02'], 'DAILY_CAP'],
    ['the next day', true, '2026-11-03', ['2026-11-02'], 'AWARDED'],
    ['4th of the month', true, '2026-11-23', four.slice(0, 3), 'AWARDED'],
    ['5th of the month', true, '2026-11-30', four, 'MONTHLY_CAP'],
    ['first of the next month', true, '2026-12-01', four, 'AWARDED'],
    ['same month of another year', true, '2027-11-01', four, 'AWARDED'],
    ['day cap is named first', true, '2026-11-23', four, 'DAILY_CAP'],
    ['old requisition', false, '2026-11-02', [], 'BEFORE_START'],
  ] as const)('%s', (_name, eligible, day, paid, expected) => {
    expect(pickupPointsResult(eligible, true, day, [...paid])).toBe(expected);
  });

  it('nothing issued earns nothing, whatever the caps', () => {
    expect(pickupPointsResult(true, false, '2026-11-02', [])).toBe('NOTHING_ISSUED');
    expect(pickupPointsResult(true, false, '2026-11-02', ['2026-11-02'])).toBe('NOTHING_ISSUED');
  });

  it('the day changes at midnight in Bangkok, not in UTC', () => {
    const lastSecond = bangkokDate(2026, 11, 30, 23, 59, 59);
    expect(bangkokDateString(lastSecond)).toBe('2026-11-30');
    expect(bangkokDateString(new Date(lastSecond.getTime() + 1000))).toBe('2026-12-01');
  });
});
