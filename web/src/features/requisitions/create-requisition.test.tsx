import { describe, expect, it, vi } from "vitest";
import { pickDate, pickOption } from "@/test/controls";
import { todayBangkok, tomorrowBangkok } from "@/lib/date";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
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

describe("NewRequisitionScreen (S-02)", () => {
  it("opens a single-material purchase request from the out-of-stock card", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const cards = await screen.findAllByTestId("material-card");
    expect(cards).toHaveLength(3);
    const search = screen.getByTestId("material-search");
    expect(screen.getByTestId("material-list-header")).toContainElement(search);
    expect(search).toHaveClass("w-full", "rounded-full");
    expect(screen.queryByRole("heading", { name: "รายการวัสดุ" })).not.toBeInTheDocument();
    expect(search.closest('[data-slot="card"]')).toBeNull();
    expect(screen.getByTestId("material-list").closest('[data-slot="card"]')).toBeNull();
    expect(screen.queryByTestId("requisition-type-fields")).not.toBeInTheDocument();
    expect(within(cards[0]).getByTestId("material-balance")).toHaveTextContent("30");
    expect(within(cards[0]).getByTestId("material-available")).toHaveTextContent("28");
    expect(within(cards[2]).getByTestId("out-of-stock-badge")).toBeInTheDocument();
    expect(within(cards[2]).queryByTestId("add-to-cart")).not.toBeInTheDocument();
    await userEvent.click(within(cards[2]).getByTestId("purchase-request-material"));
    const dialog = within(screen.getByRole("dialog", { name: "แจ้งจัดซื้อเพิ่ม" }));
    expect(dialog.getAllByTestId("selected-material")).toHaveLength(1);
    expect(dialog.getByTestId("selected-material-name")).toHaveTextContent(paper.name);
    for (const testId of ["mode-existing", "mode-new", "material-autocomplete", "pr-add-new-material", "clear-material"]) {
      expect(dialog.queryByTestId(testId)).not.toBeInTheDocument();
    }
    const minus = dialog.getByRole("button", { name: /^ลดจำนวน/ });
    expect(minus).toBeDisabled();
    await userEvent.click(dialog.getByRole("button", { name: /^เพิ่มจำนวน/ }));
    expect(dialog.getByTestId("pr-quantity")).toHaveValue("2");
    await userEvent.click(minus);
    expect(dialog.getByTestId("pr-quantity")).toHaveValue("1");
    expect(minus).toBeDisabled();
    expect(dialog.getByTestId("selected-material-name")).toHaveTextContent(paper.name);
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

  it("the purchase dialog carries over the type and room from a saved requisition draft", async () => {
    mockFetch(baseRoutes());
    seedDraft({ header: { type: "ROOM_ACTIVITY", room: 3, otherLocation: "" }, lines: [line(pen, 1)] });
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    await userEvent.click(screen.getByTestId("open-purchase-request"));
    const usage = await screen.findByTestId("pr-usage");
    expect(within(usage).getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" })).toBeChecked();
    await waitFor(() => expect(screen.getByTestId("pr-room-select")).toHaveTextContent("SC2-305"));
  });

  it("search is debounced and sent with category and sort", async () => {
    const { calls } = mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    await screen.findAllByTestId("material-card");
    await userEvent.type(screen.getByTestId("material-search"), "ปากกา");
    const desktopFilters = within(screen.getByTestId("desktop-material-filters"));
    const stationery = desktopFilters.getByRole("checkbox", { name: "เครื่องเขียน" });
    expect(stationery.closest("label")?.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    await userEvent.click(stationery);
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

  it("groups checked categories and moves unavailable materials after all available groups", async () => {
    const other = material({ id: 5, code: "IT-001", categoryId: 3, categoryName: "ไอที" });
    const availablePaper = { ...paper, id: 6, code: "PP-002", available: 5 };
    const unavailablePen = { ...pen, id: 7, code: "ST-007", available: 0 };
    const sorted = [paper, other, pen, unavailablePen, availablePaper, brush];
    mockFetch({
      ...baseRoutes(),
      "GET /materials": ({ url }) => {
        const page = Number(url.searchParams.get("page") ?? 1);
        const categoryId = Number(url.searchParams.get("categoryId"));
        const items = categoryId ? sorted.filter((item) => item.categoryId === categoryId) : sorted;
        return { body: { items: items.slice((page - 1) * 2, page * 2), total: items.length, page, pageSize: 2 } };
      },
    });
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const desktopFilters = within(screen.getByTestId("desktop-material-filters"));
    await userEvent.click(await desktopFilters.findByRole("checkbox", { name: "เครื่องเขียน" }));
    await userEvent.click(desktopFilters.getByRole("checkbox", { name: "กระดาษ" }));
    await waitFor(() => {
      const cards = screen.getAllByTestId("material-card");
      expect(cards.map((card) => card.dataset.code)).toEqual([pen.code, brush.code, availablePaper.code, paper.code, unavailablePen.code]);
      const groups = screen.getAllByTestId("material-group");
      expect(groups[0]).toHaveTextContent("เครื่องเขียน");
      expect(groups[1]).toHaveTextContent("กระดาษ");
      expect(groups[2]).toHaveTextContent(/กระดาษ.*วัสดุหมด/);
      expect(groups[3]).toHaveTextContent(/เครื่องเขียน.*วัสดุหมด/);
    });
  });

  it("places unavailable materials on the final catalogue page even when returned first by the API", async () => {
    const items = [paper, ...Array.from({ length: 24 }, (_, index) => ({ ...pen, id: 10 + index, code: `ST-${10 + index}` }))];
    mockFetch({
      ...baseRoutes(),
      "GET /materials": ({ url }) => {
        const page = Number(url.searchParams.get("page") ?? 1);
        return { body: { items: items.slice((page - 1) * 20, page * 20), total: items.length, page, pageSize: 20 } };
      },
    });
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    expect(await screen.findAllByTestId("material-card")).toHaveLength(24);
    expect(screen.queryByTestId("out-of-stock-badge")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId("page-next"));
    expect(screen.getByTestId("material-card")).toHaveAttribute("data-code", paper.code);
    expect(screen.getByTestId("out-of-stock-badge")).toBeInTheDocument();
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
    await userEvent.type(penQty, "x๓a");
    expect(screen.getAllByTestId("cart-line")).toHaveLength(1);
    expect(screen.getByTestId("cart-qty-1")).toHaveTextContent("3 ด้าม");
    expect(screen.getByTestId("cart-total")).toHaveTextContent("1 รายการ");

    const materialList = screen.getByTestId("material-list");
    const gridView = screen.getByRole("button", { name: "แสดงแบบการ์ด" });
    const listView = screen.getByRole("button", { name: "แสดงแบบรายการ" });
    expect(gridView).toHaveAttribute("aria-pressed", "true");
    expect(materialList).toHaveAttribute("data-view", "grid");
    await userEvent.click(listView);
    expect(listView).toHaveAttribute("aria-pressed", "true");
    expect(materialList).toHaveAttribute("data-view", "list");
    expect(penQty).toHaveValue("3");
    expect(screen.getByTestId("cart-qty-1")).toHaveTextContent("3 ด้าม");
    await userEvent.click(gridView);
    expect(materialList).toHaveAttribute("data-view", "grid");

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

  it("requires items before review and opens review before a type is chosen", async () => {
    mockFetch(baseRoutes());
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    const cards = await screen.findAllByTestId("material-card");
    const review = screen.getByTestId("go-review");
    expect(review).toBeDisabled();
    expect(screen.getByTestId("cart-total")).toHaveTextContent("0 รายการ");
    expect(router.push).not.toHaveBeenCalled();
    await userEvent.click(within(cards[0]).getByTestId("add-to-cart"));
    expect(review).toBeEnabled();
    await userEvent.click(review);
    expect(router.push).toHaveBeenCalledWith("/requisitions/new/review");
  });

  it("opens the catalogue with a valid saved draft when returning from review", async () => {
    mockFetch(baseRoutes());
    seedDraft({ header: { type: "OFFICIAL", room: null, otherLocation: "" }, lines: [line(pen, 2)] });
    renderWithProviders(<NewRequisitionScreen />, { user: requester });
    await screen.findByTestId("material-list");
    expect(screen.queryByRole("radio", { name: "เพื่อใช้ในงานราชการ" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("cart-qty-1")).toHaveTextContent("2 ด้าม");
  });
});

function seedDraft(draft: Omit<DraftState, "fulfillment"> & Partial<Pick<DraftState, "fulfillment">>) {
  sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
}
const line = (m: typeof pen, qty: number) => ({ materialId: m.id, code: m.code, name: m.name, model: m.model ?? null, unit: m.unit, qty, available: m.available });

async function attachReviewSignature(file = new File(["signature"], "signature.png", { type: "image/png" })) {
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = () => "blob:signature";
    static revokeObjectURL = () => {};
  });
  await userEvent.upload(screen.getByLabelText("เลือกรูปลายเซ็น"), file);
  const preview = screen.getByTestId("requester-signature-preview");
  return { file, preview };
}

async function signReview() {
  const { file } = await attachReviewSignature();
  return file;
}

describe("ReviewScreen (S-03)", () => {
  it("empty cart shows an empty state", () => {
    mockFetch(baseRoutes());
    renderWithProviders(<ReviewScreen />, { user: requester });
    expect(screen.getByTestId("review-empty")).toBeInTheDocument();
  });

  it("lets the requester change the type and retains the location and selected materials", async () => {
    mockFetch(baseRoutes());
    seedDraft({ header: { type: null, room: null, otherLocation: "" }, lines: [line(pen, 2)] });
    renderWithProviders(<ReviewScreen />, { user: requester });
    const group = within(screen.getByRole("group", { name: "ประเภทการเบิก" }));
    expect(group.getAllByRole("radio")).toHaveLength(2);
    expect(group.queryByRole("radio", { checked: true })).not.toBeInTheDocument();
    expect(screen.queryByTestId("room-select")).not.toBeInTheDocument();
    await userEvent.click(group.getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" }));
    await pickOption("room-select", "SC2-305");
    expect(group.getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" })).toBeChecked();
    expect(screen.getByTestId("review-requester")).toHaveTextContent(requester.name);
    expect(screen.getByTestId("review-location")).toHaveTextContent("SC2-305");
    await userEvent.click(within(screen.getByTestId("review-type-card-OFFICIAL")).getByText("เพื่อใช้ในงานราชการ"));
    expect(group.getByRole("radio", { name: "เพื่อใช้ในงานราชการ" })).toBeChecked();
    expect(screen.getByTestId("review-type")).toHaveTextContent("เพื่อใช้ในงานราชการ");
    expect(screen.queryByTestId("review-location")).not.toBeInTheDocument();
    expect(screen.queryByTestId("room-select")).not.toBeInTheDocument();
    expect(screen.queryByTestId("official-task")).not.toBeInTheDocument();
    await userEvent.click(group.getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" }));
    expect(screen.getByTestId("room-select")).toHaveTextContent("SC2-305");
    expect(screen.getByTestId("review-row")).toHaveTextContent(pen.name);
  });

  it("keeps a signature when its local preview fails and submits the original for server validation", async () => {
    const savedHeader = { type: "ROOM_ACTIVITY" as const, room: 1, otherLocation: "", purpose: "ใช้สอน" };
    seedDraft({ header: savedHeader, lines: [line(pen, 2), line(brush, 1)] });
    const { calls } = mockFetch({
      ...baseRoutes(),
      "POST /requisitions": { status: 201, body: requisition({ id: 8, number: "REQ-202612-0003" }) },
    });
    renderWithProviders(<ReviewScreen />, { user: requester });
    expect(screen.getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" })).toBeChecked();
    await waitFor(() => expect(screen.getByTestId("room-select")).toHaveTextContent("SC2-201"));
    expect(screen.getAllByTestId("review-row")).toHaveLength(2);
    expect(screen.queryByRole("textbox", { name: /วัตถุประสงค์/ })).not.toBeInTheDocument();
    expect(sessionStorage.getItem(DRAFT_STORAGE_KEY)).not.toContain("purpose");
    expect(screen.getByTestId("review-signature-warning")).toHaveAccessibleName("กรุณาเซ็นหรือแนบรูปลายเซ็นก่อนส่งใบเบิกวัสดุ");
    expect(screen.getByTestId("review-submit")).toBeDisabled();
    const tiff = new File(["signature"], "signature.tiff", { type: "image/tiff" });
    const { preview } = await attachReviewSignature(tiff);
    fireEvent.error(preview);
    expect(screen.getByText("signature.tiff")).toBeVisible();
    expect(screen.queryByTestId("review-signature-warning")).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "ช่องเซ็นลายเซ็น" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "เซ็นลายเซ็น" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "แนบรูปลายเซ็น" })).not.toBeInTheDocument();
    expect(screen.getByTestId("review-submit")).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "ล้างลายเซ็น" }));
    expect(screen.queryByTestId("requester-signature-preview")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "แนบรูปลายเซ็น" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "เซ็นลายเซ็น" }));
    const padDialog = screen.getByRole("dialog", { name: "เซ็นลายเซ็น" });
    expect(within(padDialog).getByRole("img", { name: "ช่องเซ็นลายเซ็น" })).toBeInTheDocument();
    expect(within(padDialog).getByRole("button", { name: "ใช้ลายเซ็น" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(padDialog).not.toBeInTheDocument();
    expect(screen.getByTestId("review-signature-warning")).toBeInTheDocument();
    expect(screen.getByTestId("review-submit")).toBeDisabled();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    await attachReviewSignature(tiff);
    await userEvent.click(screen.getByTestId("review-submit"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/requisitions/8"));
    const post = calls.find((c) => c.method === "POST" && c.path === "/requisitions")!;
    const form = post.body as FormData;
    expect(form.get("signature")).toBe(tiff);
    expect(JSON.parse(String(form.get("requisition")))).toEqual({
      type: "ROOM_ACTIVITY", roomId: 1, otherLocation: null,
      fulfillmentMethod: "PICKUP", delivery: null,
      items: [{ materialId: 1, requestedQty: 2 }, { materialId: 4, requestedQty: 1 }],
    });
    expect(screen.getByTestId("toast")).toHaveTextContent("ส่งใบเบิกวัสดุ REQ-202612-0003 เรียบร้อย");
    expect(sessionStorage.getItem(DRAFT_STORAGE_KEY)).toContain('"lines":[]');
  });

  it("UC-03: choosing delivery defaults the place to the usage room, validates and submits the delivery details", async () => {
    seedDraft({ header: { type: "ROOM_ACTIVITY", room: 3, otherLocation: "" }, lines: [line(pen, 1)] });
    const { calls } = mockFetch({
      ...baseRoutes(),
      "GET /rooms": {
        body: [
          { id: 1, name: "SC2-201", normalDeliveryMinutes: 15 },
          { id: 3, name: "SC2-305", normalDeliveryMinutes: 20 },
        ],
      },
      "GET /couriers/availability": { body: { availableCount: 0, onlineCount: 1, totalCount: 2 } },
      "POST /requisitions": { status: 201, body: requisition({ id: 9, number: "REQ-202612-0004" }) },
    });
    renderWithProviders(<ReviewScreen />, { user: requester });
    expect(screen.getByTestId("review-fulfillment")).toHaveTextContent("มารับเอง");
    expect(screen.queryByTestId("delivery-fields")).not.toBeInTheDocument();
    await signReview();

    await userEvent.click(screen.getByTestId("fulfillment-DELIVERY"));
    await waitFor(() => expect(screen.getByTestId("delivery-room-select")).toHaveTextContent("SC2-305"));
    expect(screen.getByTestId("review-fulfillment")).toHaveTextContent("ให้จัดส่ง");
    expect(screen.getByTestId("review-delivery-time")).toHaveTextContent(/ประมาณ 20 นาที · คาดว่าจะถึง .*\d{2}:\d{2} น\./);
    expect(screen.queryByTestId("delivery-date")).not.toBeInTheDocument();
    await pickOption("room-select", "SC2-201");
    expect(screen.getByTestId("review-delivery-location")).toHaveTextContent("SC2-201");
    expect(screen.getByTestId("delivery-schedule-NORMAL")).toHaveTextContent(/ประมาณ 15 นาที · คาดว่าจะถึง .*\d{2}:\d{2} น\./);
    expect(screen.getByTestId("review-delivery-time")).toHaveTextContent(/ประมาณ 15 นาที · คาดว่าจะถึง .*\d{2}:\d{2} น\./);
    await userEvent.click(screen.getByTestId("delivery-schedule-ADVANCE"));

    // date is required: the first submit only shows the field error
    await userEvent.click(screen.getByTestId("review-submit"));
    expect(await screen.findByText("กรุณาระบุวันที่ต้องการรับของ", { selector: "[data-slot=field-error], p, span, div" })).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST")).toBe(false);

    await pickDate("delivery-date", tomorrowBangkok());
    fireEvent.change(screen.getByTestId("delivery-start-time"), { target: { value: "13:15" } });
    fireEvent.change(screen.getByTestId("delivery-end-time"), { target: { value: "15:45" } });
    await userEvent.click(screen.getByTestId("delivery-handover-DROP_OFF"));
    await userEvent.type(screen.getByTestId("delivery-note"), "วางหน้าห้องได้");
    expect(screen.getByTestId("review-delivery-time")).toHaveTextContent("13:15–15:45 น.");
    expect(screen.getByTestId("review-delivery-handover")).toHaveTextContent("วางไว้ ณ จุดที่ระบุ");
    await userEvent.click(screen.getByTestId("delivery-schedule-NORMAL"));
    expect(screen.queryByTestId("review-delivery-date")).not.toBeInTheDocument();
    expect(screen.getByTestId("review-delivery-time")).toHaveTextContent(/ประมาณ 15 นาที · คาดว่าจะถึง .*\d{2}:\d{2} น\./);
    await userEvent.click(screen.getByTestId("fulfillment-PICKUP"));
    expect(screen.queryByTestId("review-delivery-location")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId("fulfillment-DELIVERY"));
    await userEvent.click(screen.getByTestId("delivery-schedule-ADVANCE"));
    await userEvent.click(screen.getByTestId("review-submit"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/requisitions/9"));
    const post = calls.find((c) => c.method === "POST" && c.path === "/requisitions")!;
    expect(JSON.parse(String((post.body as FormData).get("requisition")))).toMatchObject({
      fulfillmentMethod: "DELIVERY",
      delivery: { roomId: 1, schedule: "ADVANCE", date: tomorrowBangkok(), startTime: "13:15", endTime: "15:45", handoverMethod: "DROP_OFF", note: "วางหน้าห้องได้" },
    });
  });

  it("keeps advance delivery available while normal delivery is disabled without an online courier", async () => {
    seedDraft({ header: { type: "ROOM_ACTIVITY", room: 1, otherLocation: "" }, lines: [line(pen, 1)] });
    mockFetch({
      ...baseRoutes(),
      "GET /couriers/availability": { body: { availableCount: 1, onlineCount: 0, totalCount: 2 } },
    });
    renderWithProviders(<ReviewScreen />, { user: requester });
    await userEvent.click(screen.getByTestId("fulfillment-DELIVERY"));
    expect(screen.getByRole("radio", { name: /จัดส่งปกติ/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "เบิกล่วงหน้า" })).toBeChecked();
    expect(screen.getByTestId("delivery-date")).toBeInTheDocument();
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
    await signReview();
    await userEvent.click(await screen.findByTestId("review-submit"));
    expect(await screen.findByTestId("conflict-note")).toHaveTextContent("จำนวนไม่เพียงพอ · เบิกได้ 1 อัน");
    expect(router.push).not.toHaveBeenCalled();
    const rows = screen.getAllByTestId("review-row");
    expect(rows[0]).toHaveAttribute("data-conflict", "false");
    expect(rows[1]).toHaveAttribute("data-conflict", "true");
    // submit is blocked until the conflicting row is fixed
    expect(screen.getByTestId("review-submit")).toBeDisabled();

    // fix by lowering the quantity to the latest available
    const qty = screen.getByTestId("review-qty-4");
    await userEvent.click(within(rows[1]).getByRole("button", { name: `ลดจำนวน ${brush.name}` }));
    expect(qty).toHaveValue("2");
    expect(screen.getByTestId("review-submit")).toBeDisabled();
    await userEvent.clear(qty);
    await userEvent.type(qty, "a๑b");
    expect(qty).toHaveValue("1");
    await waitFor(() => expect(screen.getByTestId("review-submit")).toBeEnabled());
    expect(screen.queryByTestId("conflict-note")).not.toBeInTheDocument();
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
    await signReview();
    await userEvent.click(await screen.findByTestId("review-submit"));
    expect(await screen.findByTestId("conflict-note")).toHaveTextContent("รายการวัสดุหมด");
    expect(screen.getByText(brush.name).parentElement).toHaveClass("line-through", "text-neutral-500");
    expect(screen.getByRole("button", { name: `เพิ่มจำนวน ${brush.name}` })).toBeDisabled();
    const decrease = screen.getByRole("button", { name: `ลดจำนวน ${brush.name}` });
    await userEvent.click(decrease);
    await userEvent.click(decrease);
    await userEvent.click(decrease);
    expect(screen.getAllByTestId("review-row")).toHaveLength(1);
    expect(screen.getByTestId("review-submit")).toBeEnabled();
  });

  it("uses refreshed stock and images for saved lines while the review is open", async () => {
    const imageUrl = "http://localhost:3000/static/materials/ST-001.jpg";
    let available = 3;
    seedDraft({ header: { type: "OFFICIAL", room: null, otherLocation: "" }, lines: [line(pen, 2)] });
    mockFetch({
      ...baseRoutes(),
      "GET /materials": () => ({ body: { items: [{ ...pen, imageUrl, available }], total: 1, page: 1, pageSize: 100 } }),
    });
    const { client } = renderWithProviders(<ReviewScreen />, { user: requester });
    expect(await screen.findByTestId("review-material-image")).toHaveAttribute("src", imageUrl);
    const increase = screen.getByRole("button", { name: `เพิ่มจำนวน ${pen.name}` });
    await userEvent.click(increase);
    expect(screen.getByTestId("review-qty-1")).toHaveValue("3");
    expect(screen.getByTestId("review-item-count")).toHaveTextContent("1");
    expect(screen.getByTestId("review-total-quantity")).toHaveTextContent("3 หน่วย");
    expect(increase).toBeDisabled();

    available = 1;
    await act(async () => { await client.refetchQueries({ queryKey: ["materials", "review"] }); });
    expect(await screen.findByTestId("conflict-note")).toHaveTextContent("จำนวนไม่เพียงพอ · เบิกได้ 1 ด้าม");
    expect(screen.getByTestId("review-submit")).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: `ลบ ${pen.name} ออกจากตะกร้า` }));
    expect(screen.getByTestId("review-empty")).toBeInTheDocument();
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
    await signReview();
    await userEvent.click(await screen.findByTestId("review-submit"));
    expect(await screen.findByTestId("review-errors")).toHaveTextContent("ปากกาไวท์บอร์ด สีน้ำเงิน: จำนวนต้องเป็นจำนวนเต็มบวก");
  });

  it("validates the type and location on review before sending the requisition", async () => {
    seedDraft({ header: { type: null, room: null, otherLocation: "" }, lines: [line(pen, 2)] });
    const { calls } = mockFetch({ ...baseRoutes(), "POST /requisitions": { status: 201, body: requisition() } });
    renderWithProviders(<ReviewScreen />);
    const submit = screen.getByTestId("review-submit");
    expect(submit).toBeDisabled();
    expect(within(screen.getByTestId("review-type")).getByRole("img", { name: "กรุณาเลือกประเภทการเบิก" })).toBeInTheDocument();
    expect(within(screen.getByTestId("review-requester")).getByRole("img", { name: "ไม่พบข้อมูลผู้เบิก" })).toBeInTheDocument();
    await signReview();
    await userEvent.click(submit);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    await userEvent.click(screen.getByRole("radio", { name: "เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม" }));
    expect(submit).toBeEnabled();
    expect(within(screen.getByTestId("review-type")).queryByRole("img")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("review-location")).getByRole("img", { name: "กรุณาเลือกสถานที่ใช้งาน" })).toBeInTheDocument();
    await userEvent.click(submit);
    expect(screen.getByTestId("requisition-type-fields")).toHaveFocus();
    expect(screen.getByTestId("error-room-select")).toHaveTextContent("กรุณาเลือกสถานที่ใช้งาน");
    await pickOption("room-select", "สถานที่อื่น (สำหรับกิจกรรม)");
    expect(screen.getByTestId("error-other-location")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("review-submit"));
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    await userEvent.type(screen.getByTestId("other-location"), "ลานกิจกรรม");
    expect(screen.queryByTestId("error-other-location")).not.toBeInTheDocument();
    expect(screen.getByTestId("review-location")).toHaveTextContent("ลานกิจกรรม");
    expect(screen.getByTestId("review-edit")).toHaveAttribute("href", "/requisitions/new");
    expect(screen.getByTestId("review-edit")).toHaveAccessibleName("กลับไปเลือกวัสดุ");
    expect(screen.getByTestId("review-edit").textContent).toBe("");
    await userEvent.click(screen.getByTestId("review-submit"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/requisitions/7"));
    const form = calls.find((call) => call.method === "POST")?.body as FormData;
    expect(JSON.parse(String(form.get("requisition")))).toEqual({
      type: "ROOM_ACTIVITY", roomId: null, otherLocation: "ลานกิจกรรม", fulfillmentMethod: "PICKUP", delivery: null, items: [{ materialId: pen.id, requestedQty: 2 }],
    });
  });
});
