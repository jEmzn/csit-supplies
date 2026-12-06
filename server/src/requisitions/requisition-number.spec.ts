import { bangkokDate } from '../common/time/bangkok';
import { nextRequisitionNumber, requisitionPrefix } from './requisition-number';

describe('requisition number (BR-7)', () => {
  const dec6 = bangkokDate(2026, 12, 6, 9, 30);

  it('prefix uses the Bangkok year-month of the request date', () => {
    expect(requisitionPrefix(dec6)).toBe('REQ-202612-');
  });

  it('first of the month is 0001', () => {
    expect(nextRequisitionNumber(dec6, null)).toBe('REQ-202612-0001');
  });

  it('increments the last number of the same month (seed has REQ-202612-0001 -> next 0002)', () => {
    expect(nextRequisitionNumber(dec6, 'REQ-202612-0001')).toBe('REQ-202612-0002');
    expect(nextRequisitionNumber(dec6, 'REQ-202612-0099')).toBe('REQ-202612-0100');
  });

  it('restarts at 0001 in a new month', () => {
    expect(nextRequisitionNumber(bangkokDate(2027, 1, 1, 0, 0), 'REQ-202612-0042')).toBe(
      'REQ-202701-0001',
    );
  });

  it('month boundary follows Asia/Bangkok, not UTC', () => {
    // 2026-11-30T17:30Z is already 1 Dec 00:30 in Bangkok
    expect(requisitionPrefix(new Date('2026-11-30T17:30:00Z'))).toBe('REQ-202612-');
    // 2026-12-31T16:59Z is still 31 Dec 23:59 in Bangkok
    expect(requisitionPrefix(new Date('2026-12-31T16:59:00Z'))).toBe('REQ-202612-');
  });

  it('ignores a malformed previous number', () => {
    expect(nextRequisitionNumber(dec6, 'REQ-202612-XXXX')).toBe('REQ-202612-0001');
  });
});
