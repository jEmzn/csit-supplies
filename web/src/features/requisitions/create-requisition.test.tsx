import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NewRequisitionScreen } from "./NewRequisitionScreen";
import { ReviewScreen } from "./ReviewScreen";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { material, requester, requisition } from "@/test/fixtures";
import { router } from "@/test/navigation-mock";
import { DRAFT_STORAGE_KEY, type DraftState } from "@/providers/DraftProvider";

const pen = material({ id: 1, code: "ST-001", name: "ปากกาไวท์บอร์ด สีน้ำเงิน", available: 28 });
const brush = material({ id: 4, code: "ST-004", name: "แปรงลบกระดานไวท์บอร์ด", unit: "อัน", model: null, balance: 8, available: 8 });
const paper = material({ id: 3, code: "PP-001", name: "กระดาษ A4 80 แกรม", unit: "รีม", categoryId: 2, categoryName: "กระดาษ", balance: 0, available: 0 });

const baseRoutes = () => ({
  "GET /rooms": { body: [{ id: 1, name: "SC2-201" }, { id: 3, name: "SC2-305" }] },
  "GET /categories": { body: [{ id: 1, name: "เครื่องเขียน" }, { id: 2, name: "กระดาษ" }] },
  "GET /materials": { body: { items: [pen, brush, paper], total: 3, page: 1, pageSize: 24 } },
});

describe("NewRequisitionScreen (S-02)", () => {
  it("renders material cards with balance AND available, out-of-stock badge and purchase link", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const cards = await screen.findAllByTestId("material-card");
    expect(cards).toHaveLength(3);
    expect(within(cards[0]).getByTestId("material-balance")).toHaveTextContent("30");
    expect(within(cards[0]).getByTestId("material-available")).toHaveTextContent("28");
    expect(within(cards[2]).getByTestId("out-of-stock-badge")).toBeInTheDocument();
    expect(within(cards[2]).getByTestId("add-to-cart")).toBeDisabled();
    expect(within(cards[2]).getByTestId("purchase-link")).toHaveAttribute("href", "/purchase-requests/new?materialId=3");
  });

  it("type selection: room dropdown with 'สถานที่อื่น', free-text appears only for other location; official shows task field", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    await screen.findAllByTestId("material-card");
    const select = screen.getByTestId("room-select") as HTMLSelectElement;
    const labels = Array.from(select.options).map((o) => o.textContent);
    expect(labels).toEqual(["-- เลือกห้อง --", "SC2-201", "SC2-305", "สถานที่อื่น (สำหรับกิจกรรม)"]);
    expect(screen.queryByTestId("other-location")).toBeNull();
    await userEvent.selectOptions(select, "OTHER");
    expect(screen.getByTestId("other-location")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("type-official"));
    expect(screen.queryByTestId("room-select")).toBeNull();
    expect(screen.getByTestId("official-task")).toBeInTheDocument();
  });

  it("search is debounced and sent with category and sort", async () => {
    const { calls } = mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    await screen.findAllByTestId("material-card");
    await userEvent.type(screen.getByTestId("material-search"), "ปากกา");
    await userEvent.selectOptions(screen.getByTestId("category-select"), "1");
    await userEvent.selectOptions(screen.getByTestId("sort-select"), "frequency");
    await waitFor(() => {
      const last = calls.filter((c) => c.path === "/materials").at(-1)!;
      const sp = new URLSearchParams(last.search);
      expect(sp.get("q")).toBe("ปากกา");
      expect(sp.get("categoryId")).toBe("1");
      expect(sp.get("sort")).toBe("frequency");
    });
    // debounce: not one request per keystroke
    const withQ = calls.filter((c) => c.path === "/materials" && new URLSearchParams(c.search).get("q"));
    expect(withQ.length).toBeLessThanOrEqual(2);
  });

  it("cart: adds, merges duplicates (BR-4), caps at available (BR-5) and removes lines", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const cards = await screen.findAllByTestId("material-card");
    const penQty = within(cards[0]).getByTestId("qty-input");
    await userEvent.clear(penQty);
    await userEvent.type(penQty, "3");
    await userEvent.click(within(cards[0]).getByTestId("add-to-cart"));
    expect(screen.getAllByTestId("cart-line")).toHaveLength(1);
    expect(screen.getByTestId("cart-qty-1")).toHaveValue(3);

    // add the same material again -> merged into one line
    await userEvent.clear(penQty);
    await userEvent.type(penQty, "2");
    await userEvent.click(within(cards[0]).getByTestId("add-to-cart"));
    expect(screen.getAllByTestId("cart-line")).toHaveLength(1);
    expect(screen.getByTestId("cart-qty-1")).toHaveValue(5);

    // over the available amount for the brush (8)
    const brushQty = within(cards[1]).getByTestId("qty-input");
    await userEvent.clear(brushQty);
    await userEvent.type(brushQty, "9");
    await userEvent.click(within(cards[1]).getByTestId("add-to-cart"));
    expect(within(cards[1]).getByTestId("qty-error")).toHaveTextContent("เบิกได้สูงสุด 8 อัน");
    expect(screen.getAllByTestId("cart-line")).toHaveLength(1);

    // editing a cart quantity above available is rejected
    const cartQty = screen.getByTestId("cart-qty-1");
    await userEvent.clear(cartQty);
    await userEvent.type(cartQty, "29");
    expect(screen.getByTestId("cart-line-error")).toHaveTextContent("เบิกได้สูงสุด 28 ด้าม");

    await userEvent.click(screen.getByTestId("cart-remove-1"));
    expect(screen.queryAllByTestId("cart-line")).toHaveLength(0);
    expect(screen.getByTestId("cart-empty")).toBeInTheDocument();
  });

  it("cannot go to review without a room / other location (BR-3) or with an empty cart", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const cards = await screen.findAllByTestId("material-card");
    await userEvent.click(screen.getByTestId("go-review"));
    expect(screen.getByTestId("cart-form-error")).toBeInTheDocument();

    await userEvent.click(within(cards[0]).getByTestId("add-to-cart"));
    await userEvent.click(screen.getByTestId("go-review"));
    expect(screen.getByTestId("error-room-select")).toHaveTextContent("กรุณาเลือกห้องหรือสถานที่อื่น");
    expect(router.push).not.toHaveBeenCalled();

    await userEvent.selectOptions(screen.getByTestId("room-select"), "OTHER");
    await userEvent.click(screen.getByTestId("go-review"));
    expect(screen.getByTestId("error-other-location")).toBeInTheDocument();
    await userEvent.type(screen.getByTestId("other-location"), "ลานกิจกรรม");
    await userEvent.click(screen.getByTestId("go-review"));
    expect(router.push).toHaveBeenCalledWith("/requisitions/new/review");
  });

  it("OFFICIAL needs the official task", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const cards = await screen.findAllByTestId("material-card");
    await userEvent.click(screen.getByTestId("type-official"));
    await userEvent.click(within(cards[0]).getByTestId("add-to-cart"));
    await userEvent.click(screen.getByTestId("go-review"));
    expect(screen.getByTestId("error-official-task")).toBeInTheDocument();
    await userEvent.type(screen.getByTestId("official-task"), "งานประชุม");
    await userEvent.click(screen.getByTestId("go-review"));
    expect(router.push).toHaveBeenCalledWith("/requisitions/new/review");
  });
});

function seedDraft(draft: DraftState) {
  sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
}
const line = (m: typeof pen, qty: number) => ({ materialId: m.id, code: m.code, name: m.name, model: m.model ?? null, unit: m.unit, qty, available: m.available });

describe("ReviewScreen (S-03)", () => {
  it("empty cart shows an empty state", () => {
    mockFetch(baseRoutes());
    renderWithProviders(<ReviewScreen />, { user: requester });
    expect(screen.getByTestId("review-empty")).toBeInTheDocument();
  });

  it("shows type, room name, items and submits the right body; success clears the draft and opens the detail", async () => {
    seedDraft({ header: { type: "ROOM_ACTIVITY", room: 1, otherLocation: "", officialTask: "", purpose: "" }, lines: [line(pen, 2), line(brush, 1)] });
    const { calls } = mockFetch({
      ...baseRoutes(),
      "POST /requisitions": { status: 201, body: requisition({ id: 8, number: "REQ-202612-0003" }) },
    });
    renderWithProviders(<ReviewScreen />, { user: requester });
    expect(await screen.findByTestId("review-type")).toHaveTextContent("ใช้ในห้องและกิจกรรม");
    await waitFor(() => expect(screen.getByTestId("review-location")).toHaveTextContent("SC2-201"));
    expect(screen.getAllByTestId("review-row")).toHaveLength(2);
    await userEvent.type(screen.getByTestId("review-purpose"), "ใช้สอน");
    await userEvent.click(screen.getByTestId("review-submit"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/requisitions/8"));
    const post = calls.find((c) => c.method === "POST" && c.path === "/requisitions")!;
    expect(post.body).toEqual({
      type: "ROOM_ACTIVITY", roomId: 1, otherLocation: null, officialTask: null, purpose: "ใช้สอน",
      items: [{ materialId: 1, requestedQty: 2 }, { materialId: 4, requestedQty: 1 }],
    });
    expect(screen.getByTestId("toast")).toHaveTextContent("ส่งใบเบิก REQ-202612-0003 เรียบร้อย");
    expect(sessionStorage.getItem(DRAFT_STORAGE_KEY)).toContain('"lines":[]');
  });

  it("409 INSUFFICIENT_AVAILABLE: stays on the page and highlights the rows with the latest available", async () => {
    seedDraft({ header: { type: "OFFICIAL", room: null, otherLocation: "", officialTask: "ประชุม", purpose: "" }, lines: [line(pen, 2), line(brush, 3)] });
    mockFetch({
      ...baseRoutes(),
      "POST /requisitions": {
        status: 409,
        body: {
          error: {
            code: "INSUFFICIENT_AVAILABLE",
            message: "มีวัสดุบางรายการที่ยอดที่เบิกได้ไม่พอ กรุณาปรับจำนวน",
            items: [{ materialId: 4, materialName: "แปรงลบกระดานไวท์บอร์ด", requestedQty: 3, available: 1 }],
          },
        },
      },
    });
    renderWithProviders(<ReviewScreen />, { user: requester });
    await userEvent.click(await screen.findByTestId("review-submit"));
    expect(await screen.findByTestId("review-conflict")).toHaveTextContent("ยอดที่เบิกได้ไม่พอ");
    expect(router.push).not.toHaveBeenCalled();
    const rows = screen.getAllByTestId("review-row");
    expect(rows[0]).toHaveAttribute("data-conflict", "false");
    expect(rows[1]).toHaveAttribute("data-conflict", "true");
    expect(within(rows[1]).getByTestId("conflict-note")).toHaveTextContent("เบิกได้ล่าสุด 1 อัน");
    // submit is blocked until the conflicting row is fixed
    expect(screen.getByTestId("review-submit")).toBeDisabled();

    // fix by lowering the quantity to the latest available
    const qty = screen.getByTestId("review-qty-4");
    await userEvent.clear(qty);
    await userEvent.type(qty, "1");
    await waitFor(() => expect(screen.getByTestId("review-submit")).toBeEnabled());
  });

  it("409: a conflicting row can be removed", async () => {
    seedDraft({ header: { type: "OFFICIAL", room: null, otherLocation: "", officialTask: "ประชุม", purpose: "" }, lines: [line(pen, 2), line(brush, 3)] });
    mockFetch({
      ...baseRoutes(),
      "POST /requisitions": {
        status: 409,
        body: { error: { code: "INSUFFICIENT_AVAILABLE", message: "ไม่พอ", items: [{ materialId: 4, materialName: "แปรง", requestedQty: 3, available: 0 }] } },
      },
    });
    renderWithProviders(<ReviewScreen />, { user: requester });
    await userEvent.click(await screen.findByTestId("review-submit"));
    await userEvent.click(await screen.findByTestId("review-remove-4"));
    expect(screen.getAllByTestId("review-row")).toHaveLength(1);
    expect(screen.getByTestId("review-submit")).toBeEnabled();
  });

  it("400: lists the server's validation messages", async () => {
    seedDraft({ header: { type: "OFFICIAL", room: null, otherLocation: "", officialTask: "ประชุม", purpose: "" }, lines: [line(pen, 2)] });
    mockFetch({
      ...baseRoutes(),
      "POST /requisitions": {
        status: 400,
        body: { error: { code: "VALIDATION_ERROR", message: "ข้อมูลไม่ถูกต้อง", details: [{ field: "items[0].requestedQty", message: "จำนวนต้องเป็นจำนวนเต็มบวก" }] } },
      },
    });
    renderWithProviders(<ReviewScreen />, { user: requester });
    await userEvent.click(await screen.findByTestId("review-submit"));
    expect(await screen.findByTestId("review-errors")).toHaveTextContent("ปากกาไวท์บอร์ด สีน้ำเงิน: จำนวนต้องเป็นจำนวนเต็มบวก");
  });

  it("incomplete header (e.g. no room) blocks submit and points back to edit", () => {
    seedDraft({ header: { type: "ROOM_ACTIVITY", room: null, otherLocation: "", officialTask: "", purpose: "" }, lines: [line(pen, 2)] });
    mockFetch(baseRoutes());
    renderWithProviders(<ReviewScreen />, { user: requester });
    expect(screen.getByTestId("review-local-errors")).toHaveTextContent("กรุณาเลือกห้องหรือสถานที่อื่น");
    expect(screen.getByTestId("review-submit")).toBeDisabled();
    expect(screen.getByTestId("review-edit")).toHaveAttribute("href", "/requisitions/new");
  });
});
