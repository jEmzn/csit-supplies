import { describe, expect, it } from "vitest";
import {
  addToCart,
  buildCreateRequisitionBody,
  cartTotalQty,
  parseQty,
  refreshAvailability,
  removeLine,
  setLineQty,
  validateRequisitionDraft,
  type CartLine,
  type RequisitionDraftHeader,
} from "./cart";
import { material } from "@/test/fixtures";

describe("parseQty (BR-2)", () => {
  it("accepts positive integers", () => {
    expect(parseQty("1")).toBe(1);
    expect(parseQty(5)).toBe(5);
    expect(parseQty(" 12 ")).toBe(12);
  });
  it("rejects zero, negatives, decimals, empty and text", () => {
    for (const v of ["0", "-1", "1.5", "", "abc", "1e3", null, undefined, 0, -3]) expect(parseQty(v as never)).toBeNull();
  });
});

describe("addToCart", () => {
  const pen = material({ id: 1, available: 28 });

  it("adds a new line", () => {
    const r = addToCart([], pen, 3);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.cart).toMatchObject([{ materialId: 1, qty: 3, unit: "ด้าม", available: 28 }]);
  });

  it("BR-4: merges the quantity into the existing line instead of duplicating", () => {
    const first = addToCart([], pen, 3);
    if (!first.ok) throw new Error("setup");
    const second = addToCart(first.cart, pen, 2);
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.cart).toHaveLength(1);
      expect(second.cart[0].qty).toBe(5);
    }
  });

  it("BR-2: rejects non-positive or non-integer quantity", () => {
    for (const bad of [0, -1, "1.5", "", "x"]) {
      const r = addToCart([], pen, bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe("INVALID_QTY");
    }
  });

  it("BR-5: rejects quantity above available with the 'เบิกได้สูงสุด' message", () => {
    const stuff = material({ id: 4, code: "ST-004", name: "แปรงลบกระดาน", unit: "อัน", available: 8 });
    const r = addToCart([], stuff, 9);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe("EXCEEDS_AVAILABLE");
      expect(r.message).toBe("เบิกได้สูงสุด 8 อัน");
      expect(r.max).toBe(8);
    }
  });

  it("BR-5: counts what is already in the cart (existing + new must not exceed available)", () => {
    const stuff = material({ id: 4, unit: "อัน", available: 8 });
    const first = addToCart([], stuff, 6);
    if (!first.ok) throw new Error("setup");
    const r = addToCart(first.cart, stuff, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.message).toBe("เบิกได้สูงสุด 8 อัน (ในตะกร้ามีแล้ว 6)");
      expect(r.max).toBe(2);
    }
    expect(addToCart(first.cart, stuff, 2).ok).toBe(true);
  });

  it("BR-5: available = 0 can never be added", () => {
    const empty = material({ id: 3, code: "PP-001", available: 0, balance: 0 });
    const r = addToCart([], empty, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("OUT_OF_STOCK");
  });

  it("does not mutate the input cart", () => {
    const cart: CartLine[] = [];
    addToCart(cart, pen, 1);
    expect(cart).toHaveLength(0);
  });
});

describe("cart editing", () => {
  const cart: CartLine[] = [
    { materialId: 1, code: "ST-001", name: "ปากกา", model: null, unit: "ด้าม", qty: 3, available: 10 },
    { materialId: 4, code: "ST-004", name: "แปรง", model: null, unit: "อัน", qty: 1, available: 8 },
  ];

  it("setLineQty validates integer and max", () => {
    const ok = setLineQty(cart, 1, "5");
    expect(ok.ok && ok.cart[0].qty).toBe(5);
    const tooMany = setLineQty(cart, 1, 11);
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.message).toBe("เบิกได้สูงสุด 10 ด้าม");
    expect(setLineQty(cart, 1, 0).ok).toBe(false);
    expect(setLineQty(cart, 99, 1)).toEqual({ ok: true, cart });
  });

  it("setLineQty honours an availableOverride (latest from a 409)", () => {
    const r = setLineQty(cart, 1, 3, 2);
    expect(r.ok).toBe(false);
    expect(setLineQty(cart, 1, 2, 2).ok).toBe(true);
  });

  it("removeLine / cartTotalQty / refreshAvailability", () => {
    expect(removeLine(cart, 1).map((l) => l.materialId)).toEqual([4]);
    expect(cartTotalQty(cart)).toBe(4);
    const refreshed = refreshAvailability(cart, [{ materialId: 1, available: 0 }]);
    expect(refreshed[0].available).toBe(0);
    expect(refreshed[1].available).toBe(8);
  });
});

describe("requisition header (BR-3)", () => {
  const line: CartLine = { materialId: 1, code: "A", name: "A", model: null, unit: "อัน", qty: 1, available: 5 };
  const base: RequisitionDraftHeader = { type: "ROOM_ACTIVITY", room: null, otherLocation: "", officialTask: "", purpose: "" };

  it("ROOM_ACTIVITY needs a room or an other-location", () => {
    expect(validateRequisitionDraft(base, [line]).room).toBeTruthy();
    expect(validateRequisitionDraft({ ...base, room: 1 }, [line])).toEqual({});
  });

  it("choosing 'สถานที่อื่น' requires the free-text location", () => {
    const errs = validateRequisitionDraft({ ...base, room: "OTHER" }, [line]);
    expect(errs.otherLocation).toBeTruthy();
    expect(validateRequisitionDraft({ ...base, room: "OTHER", otherLocation: "  " }, [line]).otherLocation).toBeTruthy();
    expect(validateRequisitionDraft({ ...base, room: "OTHER", otherLocation: "ลานกิจกรรม" }, [line])).toEqual({});
  });

  it("OFFICIAL requires officialTask", () => {
    expect(validateRequisitionDraft({ ...base, type: "OFFICIAL" }, [line]).officialTask).toBeTruthy();
    expect(validateRequisitionDraft({ ...base, type: "OFFICIAL", officialTask: "ประชุม" }, [line])).toEqual({});
  });

  it("needs at least one item", () => {
    expect(validateRequisitionDraft({ ...base, room: 1 }, []).items).toBeTruthy();
  });

  it("builds the three request body shapes (room / other location / official)", () => {
    expect(buildCreateRequisitionBody({ ...base, room: 1, purpose: " สอน " }, [line])).toEqual({
      type: "ROOM_ACTIVITY", roomId: 1, otherLocation: null, officialTask: null, purpose: "สอน", items: [{ materialId: 1, requestedQty: 1 }],
    });
    expect(buildCreateRequisitionBody({ ...base, room: "OTHER", otherLocation: " ลาน ", officialTask: "ignored" }, [line])).toEqual({
      type: "ROOM_ACTIVITY", roomId: null, otherLocation: "ลาน", officialTask: null, purpose: null, items: [{ materialId: 1, requestedQty: 1 }],
    });
    expect(buildCreateRequisitionBody({ ...base, type: "OFFICIAL", officialTask: "ประชุม", room: 2 }, [line])).toEqual({
      type: "OFFICIAL", roomId: null, otherLocation: null, officialTask: "ประชุม", purpose: null, items: [{ materialId: 1, requestedQty: 1 }],
    });
  });
});
