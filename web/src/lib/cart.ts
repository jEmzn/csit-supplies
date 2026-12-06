import type { CreateRequisitionRequest, Material, RequisitionType } from "@/api/types";

/* ---------- cart ---------- */
export interface CartLine {
  materialId: number;
  code: string;
  name: string;
  model: string | null;
  unit: string;
  qty: number;
  /** `available` at the time the line was added/last refreshed. */
  available: number;
  imageUrl?: string | null;
}

export type AddResult =
  | { ok: true; cart: CartLine[] }
  | { ok: false; reason: "INVALID_QTY" | "OUT_OF_STOCK" | "EXCEEDS_AVAILABLE"; message: string; max: number };

/** BR-2: positive integer. Accepts numbers or numeric strings. */
export function parseQty(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

export function exceedsMessage(max: number, unit: string, inCart = 0): string {
  const base = `เบิกได้สูงสุด ${max} ${unit}`;
  return inCart > 0 ? `${base} (ในตะกร้ามีแล้ว ${inCart})` : base;
}

/**
 * Add `qty` of a material to the cart.
 * BR-2 integer >= 1, BR-4 merge duplicates, BR-5 (qty + already in cart) must not exceed available.
 */
export function addToCart(cart: CartLine[], material: Material, qty: number | string): AddResult {
  const n = parseQty(qty);
  if (n === null) {
    return { ok: false, reason: "INVALID_QTY", message: "จำนวนต้องเป็นจำนวนเต็มบวก", max: material.available };
  }
  if (material.available <= 0) {
    return { ok: false, reason: "OUT_OF_STOCK", message: "วัสดุหมด ไม่สามารถเบิกได้", max: 0 };
  }
  const existing = cart.find((l) => l.materialId === material.id);
  const inCart = existing?.qty ?? 0;
  if (inCart + n > material.available) {
    return {
      ok: false,
      reason: "EXCEEDS_AVAILABLE",
      message: exceedsMessage(material.available, material.unit, inCart),
      max: Math.max(material.available - inCart, 0),
    };
  }
  if (existing) {
    return {
      ok: true,
      cart: cart.map((l) =>
        l.materialId === material.id ? { ...l, qty: l.qty + n, available: material.available } : l,
      ),
    };
  }
  return {
    ok: true,
    cart: [
      ...cart,
      {
        materialId: material.id,
        code: material.code,
        name: material.name,
        model: material.model ?? null,
        unit: material.unit,
        qty: n,
        available: material.available,
        imageUrl: material.imageUrl ?? null,
      },
    ],
  };
}

export type UpdateResult =
  | { ok: true; cart: CartLine[] }
  | { ok: false; message: string; max: number };

/** Set a line's quantity directly (cart editing). Validates integer >= 1 and <= line.available. */
export function setLineQty(cart: CartLine[], materialId: number, qty: number | string, availableOverride?: number): UpdateResult {
  const line = cart.find((l) => l.materialId === materialId);
  if (!line) return { ok: true, cart };
  const n = parseQty(qty);
  if (n === null) return { ok: false, message: "จำนวนต้องเป็นจำนวนเต็มบวก", max: availableOverride ?? line.available };
  const max = availableOverride ?? line.available;
  if (n > max) return { ok: false, message: exceedsMessage(max, line.unit), max };
  return { ok: true, cart: cart.map((l) => (l.materialId === materialId ? { ...l, qty: n, available: max } : l)) };
}

export function removeLine(cart: CartLine[], materialId: number): CartLine[] {
  return cart.filter((l) => l.materialId !== materialId);
}

export function cartTotalQty(cart: CartLine[]): number {
  return cart.reduce((s, l) => s + l.qty, 0);
}

/** Update stored `available` on lines from fresh material data (e.g. after a 409). */
export function refreshAvailability(cart: CartLine[], latest: { materialId: number; available: number }[]): CartLine[] {
  const map = new Map(latest.map((x) => [x.materialId, x.available]));
  return cart.map((l) => (map.has(l.materialId) ? { ...l, available: map.get(l.materialId)! } : l));
}

/* ---------- requisition header (BR-3) ---------- */
export const OTHER_LOCATION = "OTHER" as const;

export interface RequisitionDraftHeader {
  type: RequisitionType;
  /** room id, or "OTHER" for "สถานที่อื่น", or null when nothing chosen. */
  room: number | typeof OTHER_LOCATION | null;
  otherLocation: string;
  officialTask: string;
  purpose: string;
}

export type HeaderErrors = Partial<Record<"room" | "otherLocation" | "officialTask" | "items", string>>;

export function validateRequisitionDraft(header: RequisitionDraftHeader, cart: CartLine[]): HeaderErrors {
  const errors: HeaderErrors = {};
  if (header.type === "ROOM_ACTIVITY") {
    if (header.room === null) {
      errors.room = "กรุณาเลือกห้องหรือสถานที่อื่น";
    } else if (header.room === OTHER_LOCATION && !header.otherLocation.trim()) {
      errors.otherLocation = "กรุณาระบุสถานที่จัดกิจกรรม";
    }
  } else if (!header.officialTask.trim()) {
    errors.officialTask = "กรุณาระบุงานราชการที่จะใช้";
  }
  if (cart.length === 0) errors.items = "กรุณาเพิ่มรายการวัสดุอย่างน้อย 1 รายการ";
  else if (cart.some((l) => parseQty(l.qty) === null)) errors.items = "จำนวนต้องเป็นจำนวนเต็มบวก";
  return errors;
}

export function buildCreateRequisitionBody(header: RequisitionDraftHeader, cart: CartLine[]): CreateRequisitionRequest {
  const purpose = header.purpose.trim() || null;
  const items = cart.map((l) => ({ materialId: l.materialId, requestedQty: l.qty }));
  if (header.type === "OFFICIAL") {
    return { type: "OFFICIAL", roomId: null, otherLocation: null, officialTask: header.officialTask.trim(), purpose, items };
  }
  if (typeof header.room === "number") {
    return { type: "ROOM_ACTIVITY", roomId: header.room, otherLocation: null, officialTask: null, purpose, items };
  }
  return {
    type: "ROOM_ACTIVITY",
    roomId: null,
    otherLocation: header.otherLocation.trim(),
    officialTask: null,
    purpose,
    items,
  };
}
