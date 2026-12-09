import { COMMON_TEXT } from "@/constants/common";
import { VALIDATION_TEXT } from "@/constants/validation";
import type { CreatePurchaseRequestItem, CreatePurchaseRequestRequest, CreateStockReceiptRequest } from "@/api/types";
import { isPastDate, todayBangkok } from "./date";
import { buildRequisitionLocation, parseQty, type RequisitionDraftHeader } from "./cart";

/* ---------- purchase request (BR-10, no past neededDate) ---------- */
export type PurchaseMode = "existing" | "new";

export interface PurchaseFormValues {
  mode: PurchaseMode;
  materialId: number | null;
  materialName: string;
  spec: string;
  unit: string;
  quantity: string;
  reason: string;
  neededDate: string; // YYYY-MM-DD
}

export type PurchaseErrors = Partial<
  Record<"materialId" | "materialName" | "unit" | "quantity" | "reason" | "neededDate", string>
>;

export function validatePurchaseForm(v: PurchaseFormValues, today: string = todayBangkok()): PurchaseErrors {
  const e: PurchaseErrors = {};
  if (v.mode === "existing") {
    if (v.materialId === null) e.materialId = VALIDATION_TEXT.selectMaterialFromList;
  } else if (!v.materialName.trim()) {
    e.materialName = VALIDATION_TEXT.materialNameRequired;
  }
  if (parseQty(v.quantity) === null) e.quantity = COMMON_TEXT.positiveIntegerRequired;
  if (!v.reason.trim()) e.reason = VALIDATION_TEXT.reasonRequired;
  if (!v.neededDate) e.neededDate = VALIDATION_TEXT.neededDateRequired;
  else if (isPastDate(v.neededDate, today)) e.neededDate = VALIDATION_TEXT.neededDateInPast;
  return e;
}

/**
 * BR-15: a catalogue material may only be requested when the total quantity of its lines is
 * more than `available` (otherwise requisition it instead). Returns the quantity error per line index.
 */
export function purchaseStockErrors(
  lines: { materialId: number | null; quantity: string; available?: number; unit: string }[],
): Record<number, string> {
  const totals = new Map<number, number>();
  for (const line of lines) {
    const qty = parseQty(line.quantity);
    if (line.materialId === null || qty === null) continue;
    totals.set(line.materialId, (totals.get(line.materialId) ?? 0) + qty);
  }
  const errors: Record<number, string> = {};
  lines.forEach((line, index) => {
    if (line.materialId === null || line.available === undefined || !totals.has(line.materialId)) return;
    const available = Math.max(0, line.available);
    if (totals.get(line.materialId)! <= available) {
      errors[index] = VALIDATION_TEXT.purchaseCoveredByStock(available, line.unit);
    }
  });
  return errors;
}

export function buildPurchaseItem(v: PurchaseFormValues): CreatePurchaseRequestItem {
  const quantity = parseQty(v.quantity) ?? 0;
  if (v.mode === "existing") {
    return { materialId: v.materialId, quantity };
  }
  return {
    materialName: v.materialName.trim(),
    spec: v.spec.trim() || null,
    unit: v.unit.trim() || null,
    quantity,
  };
}

/** `usage` = where the materials will be used, copied to the requisition created on DONE. */
export function buildPurchaseBody(v: PurchaseFormValues, usage: RequisitionDraftHeader): CreatePurchaseRequestRequest {
  const { type, ...location } = buildRequisitionLocation(usage);
  return { ...buildPurchaseItem(v), reason: v.reason.trim(), neededDate: v.neededDate, requisitionType: type, ...location };
}

/* ---------- stock receipt (BR-14) ---------- */
export interface ReceiptFormValues {
  materialId: number | null;
  quantity: string;
  receivedDate: string; // YYYY-MM-DD
}
export type ReceiptErrors = Partial<Record<"materialId" | "quantity" | "receivedDate", string>>;

export function validateReceiptForm(v: ReceiptFormValues, today: string = todayBangkok()): ReceiptErrors {
  const e: ReceiptErrors = {};
  if (v.materialId === null) e.materialId = VALIDATION_TEXT.materialRequired;
  if (parseQty(v.quantity) === null) e.quantity = COMMON_TEXT.positiveIntegerRequired;
  if (!v.receivedDate) e.receivedDate = VALIDATION_TEXT.receivedDateRequired;
  else if (v.receivedDate > today) e.receivedDate = VALIDATION_TEXT.receivedDateInFuture;
  return e;
}

export function buildReceiptBody(v: ReceiptFormValues, today: string = todayBangkok()): CreateStockReceiptRequest {
  return {
    materialId: v.materialId as number,
    quantity: parseQty(v.quantity) ?? 0,
    // today -> let the server use "now"; past dates are sent as noon Bangkok time
    receivedAt: v.receivedDate === today ? null : `${v.receivedDate}T12:00:00+07:00`,
  };
}

/* ---------- acknowledge (BR-11) ---------- */
export function validateIssuedQty(raw: string, requestedQty: number): string | undefined {
  if (!/^\d+$/.test(raw.trim())) return VALIDATION_TEXT.nonNegativeQuantityRequired;
  const n = Number(raw);
  if (n > requestedQty) return VALIDATION_TEXT.issuedQuantityTooHigh(requestedQty);
  return undefined;
}
