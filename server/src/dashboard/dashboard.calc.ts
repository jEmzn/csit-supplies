/** Pure helpers for GET /dashboard (unit-tested without a database). */

export interface YearMonth {
  year: number;
  month: number;
}

/** The `count` months ending at (and including) `current`, oldest first. */
export function lastMonths(current: YearMonth, count: number): YearMonth[] {
  const months: YearMonth[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const index = current.year * 12 + (current.month - 1) - i;
    months.push({ year: Math.floor(index / 12), month: (index % 12) + 1 });
  }
  return months;
}

export interface IssuedLine {
  requisitionId: number;
  materialId: number;
  issuedQty: number;
  at: YearMonth;
}

export interface MonthlyTrendRow extends YearMonth {
  requisitionCount: number;
  issuedQuantity: number;
}

/** Requisitions issued (acknowledged) and total quantity issued per month. */
export function monthlyTrend(months: YearMonth[], lines: IssuedLine[]): MonthlyTrendRow[] {
  return months.map((m) => {
    const inMonth = lines.filter((l) => l.at.year === m.year && l.at.month === m.month);
    return {
      ...m,
      requisitionCount: new Set(inMonth.map((l) => l.requisitionId)).size,
      issuedQuantity: inMonth.reduce((sum, l) => sum + l.issuedQty, 0),
    };
  });
}

/** Material ids ranked by quantity issued (ties: lower id first). */
export function topIssued(
  lines: Pick<IssuedLine, 'materialId' | 'issuedQty'>[],
  limit: number,
): { materialId: number; issuedQuantity: number }[] {
  const totals = new Map<number, number>();
  for (const l of lines) totals.set(l.materialId, (totals.get(l.materialId) ?? 0) + l.issuedQty);
  return [...totals]
    .filter(([, qty]) => qty > 0)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, limit)
    .map(([materialId, issuedQuantity]) => ({ materialId, issuedQuantity }));
}
