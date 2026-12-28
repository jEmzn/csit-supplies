import { compareNames } from '../common/collation';

export interface ReportMaterial {
  id: number;
  code: string;
  name: string;
  unit: string;
}

/** A dated stock movement (opening stock, receipt or issue). */
export interface Movement {
  materialId: number;
  quantity: number;
  at: Date;
}

export interface MonthlySummaryRow {
  materialId: number;
  materialCode: string;
  materialName: string;
  unit: string;
  carriedOver: number;
  received: number;
  issued: number;
  closing: number;
}

/**
 * 01-domain §3.4 for the month [start, end):
 *   carriedOver = opening(recorded < start) + receipts(< start) − issued(< start)
 *                 + first monthly receipts flagged as opening (recorded < end)
 *   received    = receipts in month + opening stock recorded in month
 *   issued      = Σ issuedQty with issuedAt (= acknowledgedAt) in month
 *   closing     = carriedOver + received − issued
 * Every material is listed (even without movement), sorted by name.
 */
export function computeMonthlySummary(
  materials: ReportMaterial[],
  movements: { openings: Movement[]; receipts: Movement[]; issues: Movement[]; monthlyOpenings?: Movement[] },
  range: { start: Date; end: Date },
): MonthlySummaryRow[] {
  const rows = new Map<number, MonthlySummaryRow>();
  for (const m of materials) {
    rows.set(m.id, {
      materialId: m.id,
      materialCode: m.code,
      materialName: m.name,
      unit: m.unit,
      carriedOver: 0,
      received: 0,
      issued: 0,
      closing: 0,
    });
  }
  const before = (d: Date) => d.getTime() < range.start.getTime();
  const within = (d: Date) =>
    d.getTime() >= range.start.getTime() && d.getTime() < range.end.getTime();

  for (const mv of [...movements.openings, ...movements.receipts]) {
    const row = rows.get(mv.materialId);
    if (!row) continue;
    if (before(mv.at)) row.carriedOver += mv.quantity;
    else if (within(mv.at)) row.received += mv.quantity;
  }
  for (const mv of movements.issues) {
    const row = rows.get(mv.materialId);
    if (!row) continue;
    if (before(mv.at)) row.carriedOver -= mv.quantity;
    else if (within(mv.at)) row.issued += mv.quantity;
  }
  for (const mv of movements.monthlyOpenings ?? []) {
    const row = rows.get(mv.materialId);
    if (row && (before(mv.at) || within(mv.at))) row.carriedOver += mv.quantity;
  }
  for (const row of rows.values()) row.closing = row.carriedOver + row.received - row.issued;

  return [...rows.values()].sort(
    (a, b) => compareNames(a.materialName, b.materialName) || a.materialId - b.materialId,
  );
}
