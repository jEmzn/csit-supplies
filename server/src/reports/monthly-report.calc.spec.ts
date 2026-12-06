import { bangkokDate, bangkokMonthRange } from '../common/time/bangkok';
import { computeMonthlySummary, Movement } from './monthly-report.calc';

/** Seed data of docs/04-data-model.md §4 reduced to the materials that move. */
const materials = [
  { id: 1, code: 'ST-001', name: 'ปากกาไวท์บอร์ด สีน้ำเงิน', unit: 'ด้าม' },
  { id: 3, code: 'PP-001', name: 'กระดาษ A4 80 แกรม', unit: 'รีม' },
  { id: 4, code: 'ST-004', name: 'แปรงลบกระดานไวท์บอร์ด', unit: 'อัน' },
  { id: 12, code: 'IT-003', name: 'แฟลชไดรฟ์', unit: 'อัน' },
  { id: 14, code: 'CL-001', name: 'กระดาษชำระม้วนใหญ่', unit: 'ม้วน' },
  { id: 2, code: 'ST-002', name: 'ปากกาไวท์บอร์ด สีแดง', unit: 'ด้าม' },
];
const opened = bangkokDate(2026, 9, 1, 8, 0);
const openings: Movement[] = [
  { materialId: 1, quantity: 40, at: opened },
  { materialId: 3, quantity: 20, at: opened },
  { materialId: 4, quantity: 10, at: opened },
  { materialId: 12, quantity: 3, at: opened },
  { materialId: 14, quantity: 30, at: opened },
  { materialId: 2, quantity: 20, at: opened },
];
const receipts: Movement[] = [{ materialId: 3, quantity: 10, at: bangkokDate(2026, 9, 15, 10, 0) }];
const issues: Movement[] = [
  { materialId: 1, quantity: 4, at: bangkokDate(2026, 10, 6, 10, 0) },
  { materialId: 3, quantity: 12, at: bangkokDate(2026, 10, 6, 10, 0) },
  { materialId: 4, quantity: 2, at: bangkokDate(2026, 10, 21, 9, 30) },
  { materialId: 12, quantity: 2, at: bangkokDate(2026, 11, 4, 11, 0) },
  { materialId: 1, quantity: 6, at: bangkokDate(2026, 11, 14, 13, 0) },
  { materialId: 3, quantity: 18, at: bangkokDate(2026, 11, 14, 13, 0) },
  { materialId: 14, quantity: 5, at: bangkokDate(2026, 11, 21, 10, 0) },
];

const report = (year: number, month: number) => {
  const rows = computeMonthlySummary(
    materials,
    { openings, receipts, issues },
    bangkokMonthRange(year, month),
  );
  return Object.fromEntries(
    rows.map((r) => [r.materialCode, [r.carriedOver, r.received, r.issued, r.closing]]),
  ) as Record<string, number[]>;
};

describe('computeMonthlySummary (01-domain §3.4, 04 §4.4)', () => {
  it('Sep 2026: opening stock recorded in the month counts as received', () => {
    const r = report(2026, 9);
    expect(r['ST-001']).toEqual([0, 40, 0, 40]);
    expect(r['PP-001']).toEqual([0, 30, 0, 30]);
  });

  it('Oct 2026', () => {
    const r = report(2026, 10);
    expect(r['ST-001']).toEqual([40, 0, 4, 36]);
    expect(r['PP-001']).toEqual([30, 0, 12, 18]);
    expect(r['ST-004']).toEqual([10, 0, 2, 8]);
  });

  it('Nov 2026 (contract example values)', () => {
    const r = report(2026, 11);
    expect(r['ST-001']).toEqual([36, 0, 6, 30]);
    expect(r['PP-001']).toEqual([18, 0, 18, 0]);
    expect(r['IT-003']).toEqual([3, 0, 2, 1]);
    expect(r['CL-001']).toEqual([30, 0, 5, 25]);
  });

  it('Dec 2026: only carried over', () => {
    const r = report(2026, 12);
    expect(r['ST-001']).toEqual([30, 0, 0, 30]);
    expect(r['PP-001']).toEqual([0, 0, 0, 0]);
  });

  it('Aug 2026 (before anything): all zero; materials without movement are still listed', () => {
    const r = report(2026, 8);
    expect(Object.keys(r)).toHaveLength(materials.length);
    expect(r['ST-002']).toEqual([0, 0, 0, 0]);
  });

  it('closing of a month equals carriedOver of the next month', () => {
    for (let m = 9; m < 12; m++) {
      const cur = report(2026, m);
      const next = report(2026, m + 1);
      for (const code of Object.keys(cur)) expect(next[code][0]).toBe(cur[code][3]);
    }
  });

  it('uses Bangkok month boundaries (issue at 00:30 Bangkok on 1 Dec is December)', () => {
    const rows = computeMonthlySummary(
      [materials[0]],
      {
        openings: [openings[0]],
        receipts: [],
        issues: [{ materialId: 1, quantity: 1, at: new Date('2026-11-30T17:30:00Z') }],
      },
      bangkokMonthRange(2026, 12),
    );
    expect(rows[0]).toMatchObject({ carriedOver: 40, issued: 1, closing: 39 });
  });

  it('summary is sorted by name', () => {
    const rows = computeMonthlySummary(
      materials,
      { openings, receipts, issues },
      bangkokMonthRange(2026, 11),
    );
    expect(rows.map((r) => r.materialCode)).toEqual([
      'PP-001',
      'CL-001',
      'ST-002',
      'ST-001',
      'ST-004',
      'IT-003',
    ]);
  });
});
