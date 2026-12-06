import {
  bangkokDate,
  bangkokDateString,
  bangkokMonthRange,
  isValidDateOnly,
  parseClientDateTime,
  toBangkokIso,
  toBangkokIsoOrNull,
} from './bangkok';

describe('Bangkok time helpers', () => {
  it('formats ISO-8601 with +07:00', () => {
    expect(toBangkokIso(new Date('2026-12-06T02:30:00Z'))).toBe('2026-12-06T09:30:00+07:00');
    expect(toBangkokIsoOrNull(null)).toBeNull();
  });

  it('builds instants from Bangkok wall-clock values', () => {
    expect(bangkokDate(2026, 12, 6, 9, 30).toISOString()).toBe('2026-12-06T02:30:00.000Z');
  });

  it('month range is [1st 00:00, next 1st 00:00) Bangkok, incl. December rollover', () => {
    const { start, end } = bangkokMonthRange(2026, 12);
    expect(start.toISOString()).toBe('2026-11-30T17:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-31T17:00:00.000Z');
  });

  it('date string uses the Bangkok calendar day', () => {
    expect(bangkokDateString(new Date('2026-12-05T18:00:00Z'))).toBe('2026-12-06');
  });

  it('validates calendar dates', () => {
    expect(isValidDateOnly('2028-02-29')).toBe(true);
    expect(isValidDateOnly('2026-02-29')).toBe(false);
    expect(isValidDateOnly('2026-1-01')).toBe(false);
  });

  it('parses client datetimes', () => {
    expect(parseClientDateTime('2026-12-06')).toEqual({
      date: bangkokDate(2026, 12, 6),
      dateOnly: true,
    });
    expect(parseClientDateTime('2026-12-06T10:00:00Z')?.date.toISOString()).toBe(
      '2026-12-06T10:00:00.000Z',
    );
    expect(parseClientDateTime('2026-12-06 10:00')?.date.toISOString()).toBe(
      '2026-12-06T03:00:00.000Z',
    );
    expect(parseClientDateTime('2026-13-06T10:00')).toBeNull();
    expect(parseClientDateTime('2026-02-30')).toBeNull();
    expect(parseClientDateTime('nope')).toBeNull();
  });
});
