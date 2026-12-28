import type { FundSource, RequisitionStatus } from '@prisma/client';

/** Stock figures of one material. Computed on every query, never stored (01-domain §3.1). */
export interface StockFigures {
  materialId: number;
  opening: number;
  received: number;
  issued: number;
  reserved: number;
  balance: number;
  available: number;
  fundBalances: Record<FundSource, number>;
}

export interface OpeningRow {
  materialId: number;
  quantity: number;
  fundSource?: FundSource;
}
export interface ReceiptRow {
  materialId: number;
  quantity: number;
  fundSource?: FundSource;
}
export interface ItemRow {
  materialId: number;
  requestedQty: number;
  issuedQty: number | null;
  status: RequisitionStatus;
  stateBudgetIssuedQty?: number | null;
}

/** Requisition statuses whose issuedQty has left the store (incl. every delivery stage). */
export const ISSUED_STATUSES: RequisitionStatus[] = [
  'ACKNOWLEDGED',
  'PREPARED',
  'ASSIGNED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

/**
 * balance   = opening + Σ receipts − Σ issuedQty (status ∈ ISSUED_STATUSES)
 * reserved  = Σ requestedQty (status = PENDING)
 * available = balance − reserved
 */
export function computeStockFigures(
  materialIds: number[],
  openings: OpeningRow[],
  receipts: ReceiptRow[],
  items: ItemRow[],
): Map<number, StockFigures> {
  const result = new Map<number, StockFigures>();
  for (const id of materialIds) {
    result.set(id, {
      materialId: id,
      opening: 0,
      received: 0,
      issued: 0,
      reserved: 0,
      balance: 0,
      available: 0,
      fundBalances: { STATE_BUDGET: 0, REVENUE: 0 },
    });
  }
  for (const o of openings) {
    const f = result.get(o.materialId);
    if (f) {
      f.opening += o.quantity;
      f.fundBalances[o.fundSource ?? 'STATE_BUDGET'] += o.quantity;
    }
  }
  for (const r of receipts) {
    const f = result.get(r.materialId);
    if (f) {
      f.received += r.quantity;
      f.fundBalances[r.fundSource ?? 'STATE_BUDGET'] += r.quantity;
    }
  }
  for (const it of items) {
    const f = result.get(it.materialId);
    if (!f) continue;
    if (it.status === 'PENDING') f.reserved += it.requestedQty;
    else if (ISSUED_STATUSES.includes(it.status)) {
      const issued = it.issuedQty ?? 0;
      const stateBudget = it.stateBudgetIssuedQty ?? issued;
      f.issued += issued;
      f.fundBalances.STATE_BUDGET -= stateBudget;
      f.fundBalances.REVENUE -= issued - stateBudget;
    }
    // CANCELLED: neither reserved nor issued
  }
  for (const f of result.values()) {
    f.balance = f.opening + f.received - f.issued;
    f.available = f.balance - f.reserved;
  }
  return result;
}
