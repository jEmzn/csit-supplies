import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MaterialCard } from "./MaterialCard";
import { addToCart, type AddResult } from "@/lib/cart";
import { material } from "@/test/fixtures";

describe("MaterialCard (S-02)", () => {
  it("shows BOTH balance and available (ยอดคงเหลือ 30 / ยอดที่เบิกได้ 28)", () => {
    render(<MaterialCard material={material()} onAdd={() => ({ ok: true, cart: [] })} />);
    expect(screen.getByTestId("material-balance")).toHaveTextContent("30");
    expect(screen.getByTestId("material-available")).toHaveTextContent("28");
    expect(screen.getByText("ยอดคงเหลือ")).toBeInTheDocument();
    expect(screen.getByText("ยอดที่เบิกได้")).toBeInTheDocument();
    expect(screen.getByText("ปากกาไวท์บอร์ด สีน้ำเงิน")).toBeInTheDocument();
    expect(screen.queryByTestId("out-of-stock-badge")).toBeNull();
  });

  it("out of stock: shows the 'หมด' badge, disables add, links to the purchase request form", () => {
    const onAdd = vi.fn();
    render(<MaterialCard material={material({ id: 3, code: "PP-001", name: "กระดาษ A4 80 แกรม", unit: "รีม", balance: 0, available: 0 })} onAdd={onAdd} />);
    expect(screen.getByTestId("out-of-stock-badge")).toHaveTextContent("หมด");
    const add = screen.getByTestId("add-to-cart");
    expect(add).toBeDisabled();
    expect(screen.queryByTestId("qty-input")).toBeNull();
    const link = screen.getByTestId("purchase-link");
    expect(link).toHaveTextContent("แจ้งจัดซื้อเพิ่ม");
    expect(link).toHaveAttribute("href", "/purchase-requests/new?materialId=3");
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("available > 0 but balance shown separately (reserved stock): still addable", () => {
    render(<MaterialCard material={material({ balance: 30, available: 1 })} onAdd={() => ({ ok: true, cart: [] })} />);
    expect(screen.getByTestId("add-to-cart")).toBeEnabled();
  });

  it("adds with the typed quantity and resets the input", async () => {
    const onAdd = vi.fn((m, q): AddResult => addToCart([], m, q));
    render(<MaterialCard material={material()} onAdd={onAdd} />);
    const qty = screen.getByTestId("qty-input");
    await userEvent.clear(qty);
    await userEvent.type(qty, "3");
    await userEvent.click(screen.getByTestId("add-to-cart"));
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), "3");
    expect(qty).toHaveValue(1);
    expect(screen.queryByTestId("qty-error")).toBeNull();
  });

  it("shows 'เบิกได้สูงสุด 8 อัน' when the quantity is over the available amount", async () => {
    const m = material({ id: 4, code: "ST-004", name: "แปรงลบกระดานไวท์บอร์ด", unit: "อัน", balance: 8, available: 8, model: null });
    render(<MaterialCard material={m} onAdd={(mm, q) => addToCart([], mm, q)} />);
    const qty = screen.getByTestId("qty-input");
    await userEvent.clear(qty);
    await userEvent.type(qty, "9");
    await userEvent.click(screen.getByTestId("add-to-cart"));
    expect(screen.getByTestId("qty-error")).toHaveTextContent("เบิกได้สูงสุด 8 อัน");
    expect(qty).toHaveValue(9);
  });

  it("rejects zero / empty quantity (BR-2)", async () => {
    render(<MaterialCard material={material()} onAdd={(mm, q) => addToCart([], mm, q)} />);
    const qty = screen.getByTestId("qty-input");
    await userEvent.clear(qty);
    await userEvent.type(qty, "0");
    await userEvent.click(screen.getByTestId("add-to-cart"));
    expect(screen.getByTestId("qty-error")).toHaveTextContent("จำนวนต้องเป็นจำนวนเต็มบวก");
  });

  it("mentions the quantity already in the cart", () => {
    render(<MaterialCard material={material()} inCartQty={3} onAdd={() => ({ ok: true, cart: [] })} />);
    expect(screen.getByTestId("in-cart-note")).toHaveTextContent("ในตะกร้าแล้ว 3 ด้าม");
  });
});
