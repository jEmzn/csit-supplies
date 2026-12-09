import { describe, expect, it } from "vitest";
import { pickDate, pickOption } from "@/test/controls";
import { todayBangkok } from "@/lib/date";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NewRequisitionScreen } from "./NewRequisitionScreen";
import { ReviewScreen } from "./ReviewScreen";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { material, purchaseRequest, requester, requisition } from "@/test/fixtures";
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

async function chooseRoom(room = "SC2-201") {
  await userEvent.click(screen.getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" }));
  await pickOption("room-select", room);
}

describe("NewRequisitionScreen (S-02)", () => {
  it("renders material cards and opens the purchase dialog with the out-of-stock item prefilled", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const cards = await screen.findAllByTestId("material-card");
    expect(cards).toHaveLength(3);
    expect(screen.getByRole("heading", { name: "รายการวัสดุ" })).toBeInTheDocument();
    const requesterNav = screen.getByTestId("main-nav");
    expect(requesterNav.parentElement).toContainElement(screen.getByTestId("requisition-type-fields"));
    expect(within(requesterNav).getAllByRole("link").map((link) => link.textContent)).toEqual(["เบิกวัสดุ", "รายการ"]);
    expect(within(cards[0]).getByTestId("material-balance")).toHaveTextContent("30");
    expect(within(cards[0]).getByTestId("material-available")).toHaveTextContent("28");
    expect(within(cards[2]).getByTestId("out-of-stock-badge")).toBeInTheDocument();
    expect(within(cards[2]).queryByTestId("add-to-cart")).not.toBeInTheDocument();
    await userEvent.click(within(cards[2]).getByTestId("purchase-request-material"));
    expect(screen.getByRole("dialog", { name: "แจ้งจัดซื้อเพิ่ม" })).toBeInTheDocument();
    expect(screen.getByTestId("selected-material-name")).toHaveTextContent(paper.name);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("submits a new material from the catalogue dialog without navigating or clearing the cart", async () => {
    const { calls } = mockFetch({ ...baseRoutes(), "POST /purchase-requests": { status: 201, body: purchaseRequest({ materialId: null }) } });
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const [card] = await screen.findAllByTestId("material-card");
    await userEvent.click(within(card).getByTestId("add-to-cart"));
    await userEvent.click(screen.getByTestId("open-purchase-request"));
    await userEvent.click(screen.getByTestId("mode-new"));
    await userEvent.type(screen.getByTestId("pr-material-name"), "ปากกาเลเซอร์");
    await userEvent.type(screen.getByTestId("pr-reason"), "ใช้สอน");
    await pickDate("pr-needed-date", todayBangkok());
    await userEvent.click(within(screen.getByTestId("pr-usage")).getByRole("radio", { name: "เพื่อใช้ในงานราชการ" }));
    await userEvent.click(screen.getByTestId("pr-submit"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(screen.queryByTestId("purchase-request-dialog")).not.toBeInTheDocument());
    expect(calls.find((call) => call.method === "POST")?.body).toMatchObject({ materialName: "ปากกาเลเซอร์", quantity: 1, requisitionType: "OFFICIAL" });
    expect(screen.getByTestId("cart-qty-1")).toHaveTextContent("1 ด้าม");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("the purchase dialog starts with the type and room already chosen on this page", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    await screen.findAllByTestId("material-card");
    await chooseRoom("SC2-305");
    await userEvent.click(screen.getByTestId("open-purchase-request"));
    const usage = await screen.findByTestId("pr-usage");
    expect(within(usage).getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" })).toBeChecked();
    await waitFor(() => expect(screen.getByTestId("pr-room-select")).toHaveTextContent("SC2-305"));
  });

  it("type selection: room dropdown with 'สถานที่อื่น', free-text appears only for other location; official asks for nothing more", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    expect(await screen.findByTestId("material-list")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const types = within(screen.getByRole("group", { name: "ประเภทการเบิก" })).getAllByRole("radio");
    expect(types).toHaveLength(2);
    expect(types[0]).not.toBeChecked();
    expect(types[1]).not.toBeChecked();
    expect(screen.queryByTestId("room-select")).not.toBeInTheDocument();
    expect(screen.queryByTestId("official-task")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" }));
    await userEvent.click(screen.getByTestId("room-select"));
    const labels = (await screen.findAllByRole("option")).map((option) => option.textContent);
    expect(labels).toEqual(["-- เลือกสถานที่ --", "SC2-201", "SC2-305", "สถานที่อื่น (สำหรับกิจกรรม)"]);
    expect(screen.queryByTestId("other-location")).toBeNull();
    await userEvent.click(screen.getByRole("option", { name: "สถานที่อื่น (สำหรับกิจกรรม)" }));
    expect(screen.getByTestId("other-location")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "เพื่อใช้ในงานราชการ" }));
    expect(screen.queryByTestId("room-select")).toBeNull();
    expect(screen.queryByTestId("other-location")).toBeNull();
    expect(screen.queryByTestId("official-task")).toBeNull();
  });

  it("search is debounced and sent with category and sort", async () => {
    const { calls } = mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    await screen.findAllByTestId("material-card");
    await userEvent.type(screen.getByTestId("material-search"), "ปากกา");
    const desktopFilters = within(screen.getByTestId("desktop-material-filters"));
    await userEvent.click(desktopFilters.getByRole("checkbox", { name: "เครื่องเขียน" }));
    await userEvent.click(desktopFilters.getByRole("radio", { name: "ความถี่" }));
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

    await userEvent.click(screen.getByRole("button", { name: "กรอง" }));
    const mobileFilters = within(screen.getByRole("dialog", { name: "กรองวัสดุ" }));
    expect(mobileFilters.getByRole("checkbox", { name: "เครื่องเขียน" })).toBeChecked();
    expect(mobileFilters.getByRole("radio", { name: "ความถี่" })).toBeChecked();
    await userEvent.click(mobileFilters.getByRole("checkbox", { name: "เครื่องเขียน" }));
    expect(desktopFilters.getByRole("checkbox", { name: "เครื่องเขียน" })).not.toBeChecked();
  });

  it("combines checked categories across API pages while keeping the server's order", async () => {
    const other = material({ id: 5, code: "IT-001", categoryId: 3, categoryName: "ไอที" });
    const sorted = [paper, other, pen, brush];
    mockFetch({
      ...baseRoutes(),
      "GET /materials": ({ url }) => {
        const page = Number(url.searchParams.get("page") ?? 1);
        const categoryId = Number(url.searchParams.get("categoryId"));
        if (url.searchParams.get("pageSize") === "100") {
          return { body: { items: sorted.slice((page - 1) * 2, page * 2), total: sorted.length, page, pageSize: 2 } };
        }
        const items = categoryId ? sorted.filter((item) => item.categoryId === categoryId) : sorted;
        return { body: { items, total: items.length, page, pageSize: 24 } };
      },
    });
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const desktopFilters = within(screen.getByTestId("desktop-material-filters"));
    await userEvent.click(await desktopFilters.findByRole("checkbox", { name: "เครื่องเขียน" }));
    await userEvent.click(desktopFilters.getByRole("checkbox", { name: "กระดาษ" }));
    await waitFor(() => {
      const cards = screen.getAllByTestId("material-card");
      expect(cards.map((card) => card.dataset.code)).toEqual([paper.code, pen.code, brush.code]);
    });
  });

  it("keeps the material controls and cart in sync when incrementing, editing, or removing a line", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const cards = await screen.findAllByTestId("material-card");
    const penCard = within(cards[0]);
    expect(penCard.queryByTestId("qty-input")).not.toBeInTheDocument();
    await userEvent.click(penCard.getByTestId("add-to-cart"));
    const penQty = penCard.getByTestId("qty-input");
    expect(penQty).toHaveValue("1");
    await userEvent.clear(penQty);
    await userEvent.type(penQty, "3");
    expect(screen.getAllByTestId("cart-line")).toHaveLength(1);
    expect(screen.getByTestId("cart-qty-1")).toHaveTextContent("3 ด้าม");

    await userEvent.click(penCard.getByTestId("add-to-cart"));
    expect(screen.getAllByTestId("cart-line")).toHaveLength(1);
    expect(screen.getByTestId("cart-qty-1")).toHaveTextContent("4 ด้าม");
    await userEvent.click(penCard.getByTestId("decrease-cart-qty"));
    expect(screen.getByTestId("cart-qty-1")).toHaveTextContent("3 ด้าม");
    expect(penQty).toHaveValue("3");

    const brushCard = within(cards[1]);
    await userEvent.click(brushCard.getByTestId("add-to-cart"));
    const brushQty = brushCard.getByTestId("qty-input");
    await userEvent.clear(brushQty);
    await userEvent.type(brushQty, "9");
    expect(brushCard.getByTestId("qty-error")).toHaveTextContent("ยอดที่เบิกได้ 8 อัน");
    expect(screen.getByTestId("cart-qty-4")).toHaveTextContent("1 อัน");
    await userEvent.click(brushCard.getByTestId("decrease-cart-qty"));
    expect(screen.queryByTestId("cart-qty-4")).not.toBeInTheDocument();
    expect(brushCard.queryByTestId("qty-input")).not.toBeInTheDocument();

    const cartItems = screen.getByTestId("cart-items");
    expect(cartItems.querySelector("input")).toBeNull();
    expect(cartItems).not.toContainElement(screen.getByTestId("go-review"));
    await userEvent.click(within(cartItems).getByRole("button", { name: `ลบ ${pen.name} ออกจากตะกร้า` }));
    expect(screen.queryAllByTestId("cart-line")).toHaveLength(0);
    expect(penCard.queryByTestId("qty-input")).not.toBeInTheDocument();
    expect(screen.getByTestId("cart-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("toast")).not.toBeInTheDocument();
  });

  it("keeps the catalogue open and requires the header and items before review", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const cards = await screen.findAllByTestId("material-card");
    await userEvent.click(screen.getByTestId("go-review"));
    expect(screen.getByTestId("error-requisition-type")).toHaveTextContent("กรุณาเลือกประเภทการเบิก");
    expect(screen.getByTestId("requisition-type-fields")).toHaveFocus();
    await userEvent.click(screen.getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" }));
    expect(screen.getByTestId("error-room-select")).toHaveTextContent("กรุณาเลือกสถานที่ใช้งาน");
    expect(router.push).not.toHaveBeenCalled();

    await pickOption("room-select", "สถานที่อื่น (สำหรับกิจกรรม)");
    expect(screen.getByTestId("error-other-location")).toBeInTheDocument();
    await userEvent.type(screen.getByTestId("other-location"), "ลานกิจกรรม");
    expect(screen.queryByTestId("error-other-location")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId("go-review"));
    expect(screen.getByTestId("cart-form-error")).toBeInTheDocument();
    await userEvent.click(within(cards[0]).getByTestId("add-to-cart"));
    await userEvent.click(screen.getByTestId("go-review"));
    expect(router.push).toHaveBeenCalledWith("/requisitions/new/review");
  });

  it("can change the draft type, shows it in the cart, and retains the cart", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    expect(screen.getByTestId("cart-type-missing")).toHaveTextContent("กรุณาเลือกประเภทการเบิก");
    expect(screen.getByTestId("cart-type-missing")).toHaveClass("text-danger-600");
    await userEvent.click(screen.getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" }));
    expect(screen.getByTestId("cart-location-missing")).toHaveTextContent("กรุณาเลือกสถานที่ใช้งาน");
    expect(screen.getByTestId("cart-location-missing")).toHaveClass("text-danger-600");
    await chooseRoom();
    expect(screen.queryByTestId("cart-location-missing")).toBeNull();
    const cards = await screen.findAllByTestId("material-card");
    await userEvent.click(within(cards[0]).getByTestId("add-to-cart"));
    expect(screen.queryByTestId("cart-type-missing")).toBeNull();
    expect(screen.getByTestId("cart-type")).toHaveTextContent("เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม");
    await waitFor(() => expect(screen.getByTestId("cart-location")).toHaveTextContent("SC2-201"));
    await userEvent.click(screen.getByRole("radio", { name: "เพื่อใช้ในงานราชการ" }));
    expect(screen.getByTestId("cart-type")).toHaveTextContent("เพื่อใช้ในงานราชการ");
    expect(screen.queryByTestId("cart-location")).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" }));
    expect(screen.getByTestId("room-select")).toHaveTextContent("SC2-201");
    await userEvent.click(screen.getByRole("radio", { name: "เพื่อใช้ในงานราชการ" }));
    expect(screen.getByTestId("cart-qty-1")).toHaveTextContent("1 ด้าม");
    await userEvent.click(screen.getByTestId("go-review"));
    expect(router.push).toHaveBeenCalledWith("/requisitions/new/review");
  });

  it("opens the catalogue with a valid saved draft when returning from review", async () => {
    mockFetch(baseRoutes());
    seedDraft({ header: { type: "OFFICIAL", room: null, otherLocation: "" }, lines: [line(pen, 2)] });
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    expect(await screen.findByRole("radio", { name: "เพื่อใช้ในงานราชการ" })).toBeChecked();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("cart-qty-1")).toHaveTextContent("2 ด้าม");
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

  it("reviews an existing draft, omits legacy purpose and submits the items", async () => {
    const savedHeader = { type: "ROOM_ACTIVITY" as const, room: 1, otherLocation: "", purpose: "ใช้สอน" };
    seedDraft({ header: savedHeader, lines: [line(pen, 2), line(brush, 1)] });
    const { calls } = mockFetch({
      ...baseRoutes(),
      "POST /requisitions": { status: 201, body: requisition({ id: 8, number: "REQ-202612-0003" }) },
    });
    renderWithProviders(<ReviewScreen />, { user: requester });
    expect(await screen.findByTestId("review-type")).toHaveTextContent("เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม");
    await waitFor(() => expect(screen.getByTestId("review-location")).toHaveTextContent("SC2-201"));
    expect(screen.getAllByTestId("review-row")).toHaveLength(2);
    expect(screen.queryByRole("textbox", { name: /วัตถุประสงค์/ })).not.toBeInTheDocument();
    expect(sessionStorage.getItem(DRAFT_STORAGE_KEY)).not.toContain("purpose");
    await userEvent.click(screen.getByTestId("review-submit"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/requisitions/8"));
    const post = calls.find((c) => c.method === "POST" && c.path === "/requisitions")!;
    expect(post.body).toEqual({
      type: "ROOM_ACTIVITY", roomId: 1, otherLocation: null,
      items: [{ materialId: 1, requestedQty: 2 }, { materialId: 4, requestedQty: 1 }],
    });
    expect(screen.getByTestId("toast")).toHaveTextContent("ส่งใบเบิกวัสดุ REQ-202612-0003 เรียบร้อย");
    expect(sessionStorage.getItem(DRAFT_STORAGE_KEY)).toContain('"lines":[]');
  });

  it("409 INSUFFICIENT_AVAILABLE: stays on the page and highlights the rows with the latest available", async () => {
    seedDraft({ header: { type: "OFFICIAL", room: null, otherLocation: "" }, lines: [line(pen, 2), line(brush, 3)] });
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
    seedDraft({ header: { type: "OFFICIAL", room: null, otherLocation: "" }, lines: [line(pen, 2), line(brush, 3)] });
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
    seedDraft({ header: { type: "OFFICIAL", room: null, otherLocation: "" }, lines: [line(pen, 2)] });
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
    seedDraft({ header: { type: "ROOM_ACTIVITY", room: null, otherLocation: "" }, lines: [line(pen, 2)] });
    mockFetch(baseRoutes());
    renderWithProviders(<ReviewScreen />, { user: requester });
    expect(screen.getByTestId("review-local-errors")).toHaveTextContent("กรุณาเลือกสถานที่ใช้งาน");
    expect(screen.getByTestId("review-submit")).toBeDisabled();
    expect(screen.getByTestId("review-edit")).toHaveAttribute("href", "/requisitions/new");
    expect(screen.getByTestId("review-edit")).toHaveAccessibleName("กลับไปเลือกวัสดุ");
    expect(screen.getByTestId("review-edit").textContent).toBe("");
  });
});
