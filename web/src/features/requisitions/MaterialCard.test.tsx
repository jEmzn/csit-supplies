import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MaterialCard } from "./MaterialCard";
import { addToCart, setLineQty } from "@/lib/cart";
import { material } from "@/test/fixtures";

const actions = {
  onAdd: () => ({ ok: true as const, cart: [] }),
  onSetQty: () => ({ ok: true as const, cart: [] }),
  onRemove: () => {},
  onRequestPurchase: () => {},
};

function setQtyFor(m: ReturnType<typeof material>) {
  const cart = addToCart([], m, 1);
  if (!cart.ok) throw new Error(cart.message);
  return (qty: string | number) => setLineQty(cart.cart, m.id, qty);
}

describe("MaterialCard (S-02)", () => {
  it("shows BOTH balance and available (ยอดคงเหลือ 30 / ยอดที่เบิกได้ 28)", () => {
    render(<MaterialCard material={material()} inCartQty={0} {...actions} />);
    expect(screen.getByTestId("material-balance")).toHaveTextContent("30");
    expect(screen.getByTestId("material-available")).toHaveTextContent("28");
    expect(screen.getByText("ยอดคงเหลือ")).toBeInTheDocument();
    expect(screen.getByText("ยอดที่เบิกได้")).toBeInTheDocument();
    expect(screen.getByText("ปากกาไวท์บอร์ด สีน้ำเงิน")).toBeInTheDocument();
    expect(screen.queryByTestId("out-of-stock-badge")).toBeNull();
  });

  it("out of stock: the purchase request button is the only action", async () => {
    const onRequestPurchase = vi.fn();
    render(<MaterialCard material={material({ id: 3, code: "PP-001", name: "กระดาษ A4 80 แกรม", unit: "รีม", balance: 0, available: 0 })} inCartQty={1} {...actions} onRequestPurchase={onRequestPurchase} />);
    expect(screen.getByTestId("out-of-stock-badge")).toHaveTextContent("หมด");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByTestId("qty-input")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "แจ้งจัดซื้อเพิ่ม" }));
    expect(onRequestPurchase).toHaveBeenCalledOnce();
  });

  it("available > 0 but balance shown separately (reserved stock): still addable", () => {
    render(<MaterialCard material={material({ balance: 30, available: 1 })} inCartQty={0} {...actions} />);
    expect(screen.getByTestId("add-to-cart")).toBeEnabled();
  });

  it("offers only the add button before the item is in the cart", async () => {
    const onAdd = vi.fn(actions.onAdd);
    render(<MaterialCard material={material()} inCartQty={0} {...actions} onAdd={onAdd} />);
    expect(screen.queryByTestId("qty-input")).not.toBeInTheDocument();
    expect(screen.queryByTestId("decrease-cart-qty")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId("add-to-cart"));
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("shows 'ยอดที่เบิกได้ 8 อัน' when the quantity is over the available amount", async () => {
    const m = material({ id: 4, code: "ST-004", name: "แปรงลบกระดานไวท์บอร์ด", unit: "อัน", balance: 8, available: 8, model: null });
    render(<MaterialCard material={m} inCartQty={1} {...actions} onSetQty={setQtyFor(m)} />);
    const qty = screen.getByTestId("qty-input");
    await userEvent.clear(qty);
    await userEvent.type(qty, "9");
    expect(screen.getByTestId("qty-error")).toHaveTextContent("ยอดที่เบิกได้ 8 อัน");
    expect(qty).toHaveValue("9");
  });

  it("rejects zero / empty quantity (BR-2)", async () => {
    const m = material();
    render(<MaterialCard material={m} inCartQty={1} {...actions} onSetQty={setQtyFor(m)} />);
    const qty = screen.getByTestId("qty-input");
    await userEvent.clear(qty);
    await userEvent.type(qty, "0");
    expect(screen.getByTestId("qty-error")).toHaveTextContent("จำนวนต้องเป็นจำนวนเต็มบวก");
  });

  it("shows the current cart quantity in a numeric keyboard field without a native stepper", () => {
    render(<MaterialCard material={material()} inCartQty={3} {...actions} />);
    const qty = screen.getByTestId("qty-input");
    expect(qty).toHaveValue("3");
    expect(qty).toHaveAttribute("type", "text");
    expect(qty).toHaveAttribute("inputmode", "numeric");
    expect(qty.parentElement).toHaveClass("rounded-full", "border");
    expect(qty.parentElement).toContainElement(screen.getByTestId("decrease-cart-qty"));
    expect(qty.parentElement).toContainElement(screen.getByTestId("add-to-cart"));
    expect(screen.queryByText(/ในตะกร้าแล้ว/)).not.toBeInTheDocument();
  });
});
