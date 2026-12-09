import { describe, expect, it } from "vitest";
import {
  buildPurchaseBody,
  buildReceiptBody,
  purchaseStockErrors,
  validateIssuedQty,
  validatePurchaseForm,
  validateReceiptForm,
  type PurchaseFormValues,
} from "./validation";

const TODAY = "2026-12-06";
const existing: PurchaseFormValues = {
  mode: "existing", materialId: 3, materialName: "", spec: "", unit: "รีม", quantity: "20", reason: "กระดาษหมด", neededDate: "2026-12-15",
};
const brandNew: PurchaseFormValues = {
  mode: "new", materialId: null, materialName: "ปากกาเลเซอร์พรีเซนต์", spec: "USB-C", unit: "อัน", quantity: "2", reason: "ใช้สอน", neededDate: "2027-01-05",
};

describe("purchase request validation", () => {
  it("accepts a valid in-system request and a valid not-in-system request", () => {
    expect(validatePurchaseForm(existing, TODAY)).toEqual({});
    expect(validatePurchaseForm(brandNew, TODAY)).toEqual({});
  });

  it("BR-10: needs materialId (existing) or materialName (new)", () => {
    expect(validatePurchaseForm({ ...existing, materialId: null }, TODAY).materialId).toBeTruthy();
    expect(validatePurchaseForm({ ...brandNew, materialName: "   " }, TODAY).materialName).toBeTruthy();
  });

  it("BR-2: quantity must be a positive integer", () => {
    for (const q of ["0", "-2", "1.5", "", "abc"]) expect(validatePurchaseForm({ ...existing, quantity: q }, TODAY).quantity).toBeTruthy();
  });

  it("requires a reason and a needed date", () => {
    const errs = validatePurchaseForm({ ...existing, reason: " ", neededDate: "" }, TODAY);
    expect(errs.reason).toBeTruthy();
    expect(errs.neededDate).toBeTruthy();
  });

  it("rejects a neededDate in the past, allows today and the future", () => {
    expect(validatePurchaseForm({ ...existing, neededDate: "2026-12-05" }, TODAY).neededDate).toContain("ผ่านมาแล้ว");
    expect(validatePurchaseForm({ ...existing, neededDate: TODAY }, TODAY)).toEqual({});
    expect(validatePurchaseForm({ ...existing, neededDate: "2026-12-07" }, TODAY)).toEqual({});
  });

  it("builds the two request body shapes, with where the materials will be used", () => {
    const room = { type: "ROOM_ACTIVITY", room: 1, otherLocation: "" } as const;
    const official = { type: "OFFICIAL", room: null, otherLocation: "" } as const;
    expect(buildPurchaseBody(existing, room)).toEqual({
      materialId: 3, quantity: 20, reason: "กระดาษหมด", neededDate: "2026-12-15",
      requisitionType: "ROOM_ACTIVITY", roomId: 1, otherLocation: null,
    });
    expect(buildPurchaseBody({ ...brandNew, spec: " " }, official)).toEqual({
      materialName: "ปากกาเลเซอร์พรีเซนต์", spec: null, unit: "อัน", quantity: 2, reason: "ใช้สอน", neededDate: "2027-01-05",
      requisitionType: "OFFICIAL", roomId: null, otherLocation: null,
    });
  });
});

describe("purchase quantity vs available (BR-15)", () => {
  it("rejects a catalogue material whose total quantity is not more than available", () => {
    expect(purchaseStockErrors([{ materialId: 1, quantity: "10", available: 10, unit: "ด้าม" }])).toEqual({
      0: "ยอดที่เบิกได้ยังมี 10 ด้าม จำนวนที่ขอจัดซื้อเพิ่มต้องมากกว่ายอดที่เบิกได้",
    });
    expect(purchaseStockErrors([{ materialId: 1, quantity: "5", available: 10, unit: "ด้าม" }])[0]).toBeTruthy();
    expect(purchaseStockErrors([{ materialId: 1, quantity: "11", available: 10, unit: "ด้าม" }])).toEqual({});
  });

  it("sums repeated lines and skips lines outside the catalogue", () => {
    const lines = [
      { materialId: 1, quantity: "4", available: 10, unit: "ด้าม" },
      { materialId: null, quantity: "1", unit: "อัน" },
      { materialId: 1, quantity: "6", available: 10, unit: "ด้าม" },
    ];
    expect(Object.keys(purchaseStockErrors(lines))).toEqual(["0", "2"]);
    expect(purchaseStockErrors([lines[0], { ...lines[2], quantity: "7" }])).toEqual({});
  });
});

describe("stock receipt validation (BR-14)", () => {
  const ok = { materialId: 3, quantity: "50", receivedDate: TODAY };
  it("accepts a valid receipt", () => expect(validateReceiptForm(ok, TODAY)).toEqual({}));
  it("needs a material and an integer >= 1", () => {
    expect(validateReceiptForm({ ...ok, materialId: null }, TODAY).materialId).toBeTruthy();
    expect(validateReceiptForm({ ...ok, quantity: "0" }, TODAY).quantity).toBeTruthy();
    expect(validateReceiptForm({ ...ok, quantity: "2.5" }, TODAY).quantity).toBeTruthy();
  });
  it("rejects a future date", () => {
    expect(validateReceiptForm({ ...ok, receivedDate: "2026-12-07" }, TODAY).receivedDate).toContain("อนาคต");
    expect(validateReceiptForm({ ...ok, receivedDate: "2026-12-01" }, TODAY)).toEqual({});
  });
  it("sends null for today (server time) and a Bangkok timestamp for past dates", () => {
    expect(buildReceiptBody(ok, TODAY)).toEqual({ materialId: 3, quantity: 50, receivedAt: null });
    expect(buildReceiptBody({ ...ok, receivedDate: "2026-12-01" }, TODAY)).toEqual({
      materialId: 3, quantity: 50, receivedAt: "2026-12-01T12:00:00+07:00",
    });
  });
});

describe("issued quantity (BR-11)", () => {
  it("accepts 0..requested", () => {
    expect(validateIssuedQty("0", 5)).toBeUndefined();
    expect(validateIssuedQty("5", 5)).toBeUndefined();
  });
  it("rejects above requested, negatives, decimals and blanks", () => {
    expect(validateIssuedQty("6", 5)).toContain("ไม่เกินจำนวนที่ขอ");
    expect(validateIssuedQty("-1", 5)).toBeTruthy();
    expect(validateIssuedQty("1.5", 5)).toBeTruthy();
    expect(validateIssuedQty("", 5)).toBeTruthy();
  });
});
