import { lastMonths, monthlyTrend, topIssued } from './dashboard.calc';

describe('dashboard.calc', () => {
  it('lastMonths crosses the year boundary, oldest first', () => {
    expect(lastMonths({ year: 2027, month: 2 }, 4)).toEqual([
      { year: 2026, month: 11 },
      { year: 2026, month: 12 },
      { year: 2027, month: 1 },
      { year: 2027, month: 2 },
    ]);
  });

  it('monthlyTrend counts distinct requisitions and sums quantity per month', () => {
    const months = lastMonths({ year: 2026, month: 12 }, 2);
    const rows = monthlyTrend(months, [
      { requisitionId: 1, materialId: 1, issuedQty: 2, at: { year: 2026, month: 11 } },
      { requisitionId: 1, materialId: 2, issuedQty: 3, at: { year: 2026, month: 11 } },
      { requisitionId: 2, materialId: 1, issuedQty: 4, at: { year: 2026, month: 12 } },
      { requisitionId: 3, materialId: 1, issuedQty: 9, at: { year: 2026, month: 1 } },
    ]);
    expect(rows).toEqual([
      { year: 2026, month: 11, requisitionCount: 1, issuedQuantity: 5 },
      { year: 2026, month: 12, requisitionCount: 1, issuedQuantity: 4 },
    ]);
  });

  it('topIssued ranks by quantity, skips zero, and limits', () => {
    expect(
      topIssued(
        [
          { materialId: 3, issuedQty: 2 },
          { materialId: 1, issuedQty: 5 },
          { materialId: 2, issuedQty: 5 },
          { materialId: 3, issuedQty: 1 },
          { materialId: 4, issuedQty: 0 },
        ],
        2,
      ),
    ).toEqual([
      { materialId: 1, issuedQuantity: 5 },
      { materialId: 2, issuedQuantity: 5 },
    ]);
  });
});
