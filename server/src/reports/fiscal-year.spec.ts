import { bangkokDate } from '../common/time/bangkok';
import { fiscalYearMonths, fiscalYearOf, fiscalYearRange, roundBaht } from './fiscal-year';

describe('fiscal year (1 Oct – 30 Sep, Bangkok time)', () => {
  it('October starts the next fiscal year', () => {
    expect(fiscalYearOf(bangkokDate(2026, 9, 30, 23, 59))).toBe(2026);
    expect(fiscalYearOf(bangkokDate(2026, 10, 1, 0, 0))).toBe(2027);
    expect(fiscalYearOf(bangkokDate(2027, 9, 1))).toBe(2027);
  });

  it('range and months run from October to September', () => {
    expect(fiscalYearRange(2027)).toEqual({
      start: bangkokDate(2026, 10, 1),
      end: bangkokDate(2027, 10, 1),
    });
    const months = fiscalYearMonths(2027);
    expect(months[0]).toEqual({ year: 2026, month: 10 });
    expect(months[2]).toEqual({ year: 2026, month: 12 });
    expect(months[3]).toEqual({ year: 2027, month: 1 });
    expect(months[11]).toEqual({ year: 2027, month: 9 });
  });

  it('rounds money to satang', () => {
    expect(roundBaht(0.1 + 0.2)).toBe(0.3);
    expect(roundBaht(12.345)).toBe(12.35);
  });
});
