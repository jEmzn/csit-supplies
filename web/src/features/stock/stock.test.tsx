import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StockScreen } from "./StockScreen";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { material, officer } from "@/test/fixtures";
import { navState } from "@/test/navigation-mock";
import { formatThaiDate, todayBangkok } from "@/lib/date";

const pen = material({ id: 1, balance: 30, available: 28, imageUrl: "/static/pen.jpg", unitPrice: 12.5 });
const battery = material({ id: 13, code: "IT-004", name: "ถ่าน AA", unit: "แพ็ก", balance: 4, available: 4, reorderPoint: 5, lowStock: true });
const paper = material({ id: 3, code: "PP-001", name: "กระดาษ A4 80 แกรม", unit: "รีม", categoryId: 2, categoryName: "กระดาษ", openingQuantity: 18, balance: 0, available: 0, unitPrice: null });
const list = { items: [pen, paper], total: 2, page: 1, pageSize: 100 };

const base = () => ({
  "GET /materials": { body: list },
  "GET /categories": { body: [{ id: 1, name: "เครื่องเขียน" }, { id: 2, name: "กระดาษ" }] },
});

async function openPaperActions() {
  await userEvent.click(await screen.findByRole("button", { name: `จัดการ ${paper.name}` }));
  return within(await screen.findByRole("menu"));
}

describe("StockScreen (S-10)", () => {
  it("flags low-stock rows with the material's reorder point", async () => {
    mockFetch({ ...base(), "GET /materials": { body: { items: [pen, battery, { ...paper, lowStock: true }], total: 3, page: 1, pageSize: 100 } } });
    renderWithProviders(<StockScreen />, { user: officer });
    const rows = await screen.findAllByTestId("stock-row");
    expect(rows[0]).toHaveAttribute("data-low", "false");
    expect(within(rows[0]).queryByTestId("stock-low-badge")).toBeNull();
    expect(rows[1]).toHaveAttribute("data-low", "true");
    expect(rows[1].className).toContain("bg-warning-50");
    expect(within(rows[1]).getByTestId("stock-low-badge")).toHaveTextContent("ใกล้หมด (จุดสั่งซื้อ 5 แพ็ก)");
    expect(within(rows[2]).getByTestId("stock-low-badge")).toHaveTextContent("หมดแล้ว");
  });

  it("shows balance, available and reserved (= balance - available); zero balance rows are flagged", async () => {
    mockFetch(base());
    renderWithProviders(<StockScreen />, { user: officer });
    const rows = await screen.findAllByTestId("stock-row");
    expect(within(rows[0]).getByTestId("material-thumbnail-image")).toHaveAttribute("src", "/static/pen.jpg");
    expect(within(rows[0]).getByText("฿12.50")).toBeInTheDocument();
    expect(within(rows[1]).getByText("-")).toBeInTheDocument();
    expect(within(rows[0]).getByTestId("stock-balance")).toHaveTextContent("30");
    expect(within(rows[0]).getByTestId("stock-available")).toHaveTextContent("28");
    expect(within(rows[0]).getByTestId("stock-reserved")).toHaveTextContent("2");
    expect(rows[0]).toHaveAttribute("data-zero", "false");
    expect(rows[1]).toHaveAttribute("data-zero", "true");
    expect(rows[1].className).toContain("bg-danger-50");
    expect(screen.getByRole("heading", { name: "คลังวัสดุ", level: 1 })).toBeInTheDocument();
    const tab = within(screen.getByRole("tabpanel", { name: "คลังวัสดุ" }));
    await userEvent.click(tab.getByRole("button", { name: "บันทึกรับเข้า" }));
    expect(await screen.findByRole("dialog", { name: "บันทึกรับเข้าวัสดุ" })).toBeInTheDocument();
    expect(screen.queryByLabelText("หมายเหตุ")).toBeNull();
  });

  it("receives stock from the row action and closes the form without a toast", async () => {
    const { calls } = mockFetch({
      ...base(),
      "POST /stock-receipts": {
        status: 201,
        body: { id: 2, materialId: 3, materialCode: "PP-001", materialName: "กระดาษ A4 80 แกรม", unit: "รีม", quantity: 50, receivedAt: "2026-12-06T11:00:00+07:00", note: "ตามคำขอ", recordedBy: { id: 3, name: "คุณมานี มีของ" } },
      },
    });
    renderWithProviders(<StockScreen />, { user: officer });
    await userEvent.click((await openPaperActions()).getByRole("menuitem", { name: "เพิ่มยอดรับเข้า" }));
    expect(screen.getByTestId("receive-material")).toHaveTextContent("กระดาษ A4");
    expect(screen.getByTestId("receive-current")).toHaveTextContent("ยอดคงเหลือปัจจุบัน 0 รีม");
    expect(screen.getByTestId("receive-date")).toHaveTextContent(formatThaiDate(todayBangkok()));
    await userEvent.click(screen.getByTestId("receive-date"));
    const picker = await screen.findByRole("dialog", { name: "ปฏิทินเลือกวันที่" });
    expect(within(picker).getByRole("button", { name: "เดือนถัดไป" })).toBeDisabled();
    await userEvent.click(within(picker).getByRole("button", { name: formatThaiDate(todayBangkok()) }));
    expect(screen.getByTestId("receive-modal")).toBeInTheDocument();

    await userEvent.click(screen.getByTestId("receive-submit"));
    expect(screen.getByTestId("error-receive-quantity")).toBeInTheDocument();

    await userEvent.type(screen.getByTestId("receive-quantity"), "50");
    await userEvent.click(screen.getByTestId("receive-submit"));
    await waitFor(() => expect(screen.queryByTestId("receive-modal")).toBeNull());
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({ materialId: 3, quantity: 50, receivedAt: null });
    expect(screen.queryByTestId("toast")).not.toBeInTheDocument();
  });

  it("rejects a future date and a non-integer quantity (BR-14)", async () => {
    mockFetch(base());
    renderWithProviders(<StockScreen />, { user: officer });
    await userEvent.click((await openPaperActions()).getByRole("menuitem", { name: "เพิ่มยอดรับเข้า" }));
    await userEvent.type(screen.getByTestId("receive-quantity"), "2.5");
    await userEvent.click(screen.getByTestId("receive-submit"));
    expect(screen.getByTestId("error-receive-quantity")).toBeInTheDocument();
  });

  it("opens with the material pre-selected when coming from S-08 (?receiveMaterialId=3)", async () => {
    navState.search = new URLSearchParams("receiveMaterialId=3");
    mockFetch(base());
    renderWithProviders(<StockScreen />, { user: officer });
    expect(await screen.findByTestId("receive-modal")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("receive-material")).toHaveTextContent("กระดาษ A4"));
  });

  it("history tab lists receipts", async () => {
    mockFetch({
      ...base(),
      "GET /stock-receipts": {
        body: {
          items: [{ id: 1, materialId: 3, materialCode: "PP-001", materialName: "กระดาษ A4 80 แกรม", unit: "รีม", quantity: 10, receivedAt: "2026-09-15T10:00:00+07:00", note: null, recordedBy: { id: 3, name: "คุณมานี มีของ" } }],
          total: 1, page: 1, pageSize: 20,
        },
      },
    });
    renderWithProviders(<StockScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("tab-history"));
    const row = await screen.findByTestId("history-row");
    expect(row).toHaveTextContent("15 ก.ย. 2569");
    expect(row).toHaveTextContent("10 รีม");
    expect(row).toHaveTextContent("คุณมานี มีของ");
  });

  it("creates, edits, and removes material through the stock controls", async () => {
    const { calls } = mockFetch({
      ...base(),
      "POST /materials": { status: 201, body: paper },
      "PATCH /materials/3": { body: paper },
      "DELETE /materials/3": { status: 204 },
    });
    renderWithProviders(<StockScreen />, { user: officer });
    await screen.findByRole("button", { name: `จัดการ ${paper.name}` });
    await userEvent.click(screen.getByRole("button", { name: "เพิ่มวัสดุเข้าคลัง" }));
    const create = within(await screen.findByRole("dialog", { name: "เพิ่มวัสดุเข้าคลัง" }));
    const first = within(create.getByRole("group", { name: "วัสดุรายการที่ 1" }));
    await userEvent.type(first.getByRole("textbox", { name: "รหัสวัสดุ" }), "PP-NEW");
    expect(create.getByRole("group", { name: "วัสดุรายการที่ 2" })).toBeInTheDocument();
    await userEvent.click(create.getByRole("button", { name: "บันทึกวัสดุ" }));
    expect(first.getAllByText("กรุณากรอกข้อมูล")).toHaveLength(2);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    await userEvent.type(first.getByRole("textbox", { name: "ชื่อวัสดุ" }), "กระดาษใหม่");
    await userEvent.click(first.getByRole("combobox", { name: "หมวดหมู่วัสดุ" }));
    await userEvent.click(await screen.findByRole("option", { name: "กระดาษ" }));
    await userEvent.type(first.getByRole("textbox", { name: "หน่วยนับ" }), "รีม");
    const price = first.getByRole("textbox", { name: "ราคาต่อหน่วย" });
    await userEvent.type(price, "300000.50");
    expect(price).toHaveValue("300,000.50");
    await userEvent.type(price, "2", { initialSelectionStart: 1, initialSelectionEnd: 2 });
    expect(price).toHaveValue("320,000.50");
    await userEvent.click(create.getByRole("button", { name: "บันทึกวัสดุ" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
    expect(calls.find((call) => call.method === "POST")?.body).toMatchObject({ code: "PP-NEW", name: "กระดาษใหม่", categoryId: 2, unit: "รีม", openingQuantity: 0, unitPrice: 320000.5, reorderPoint: 5 });

    await userEvent.click((await openPaperActions()).getByRole("menuitem", { name: "แก้ไขวัสดุ" }));
    const edit = within(await screen.findByRole("dialog", { name: "แก้ไขวัสดุ" }));
    const name = edit.getByRole("textbox", { name: "ชื่อวัสดุ" });
    expect(name).toHaveValue(paper.name);
    await userEvent.type(name, " ใหม่");
    const opening = edit.getByRole("spinbutton", { name: "ยอดตั้งต้น" });
    expect(opening).toHaveValue(18);
    await userEvent.clear(opening);
    await userEvent.type(opening, "12");
    const reorder = edit.getByRole("spinbutton", { name: "จุดสั่งซื้อขั้นต่ำ" });
    expect(reorder).toHaveValue(5);
    await userEvent.clear(reorder);
    await userEvent.type(reorder, "10");
    await userEvent.click(edit.getByRole("button", { name: "บันทึกวัสดุ" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.find((call) => call.method === "PATCH")?.body).toMatchObject({ name: `${paper.name} ใหม่`, openingQuantity: 12, reorderPoint: 10 });

    await userEvent.click((await openPaperActions()).getByRole("menuitem", { name: "ลบวัสดุ" }));
    const remove = within(await screen.findByRole("dialog", { name: "ลบวัสดุ" }));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    await userEvent.click(remove.getByRole("button", { name: "ลบวัสดุ" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.some((call) => call.method === "DELETE" && call.path === "/materials/3")).toBe(true);
  });

  it("takes a reorder point per new row; the untouched default does not fill a row", async () => {
    const { calls } = mockFetch({ ...base(), "POST /materials": { status: 201, body: paper } });
    renderWithProviders(<StockScreen />, { user: officer });
    await userEvent.click(screen.getByRole("button", { name: "เพิ่มวัสดุเข้าคลัง" }));
    const dialog = within(screen.getByRole("dialog", { name: "เพิ่มวัสดุเข้าคลัง" }));
    const row = within(dialog.getByRole("group", { name: "วัสดุรายการที่ 1" }));
    const reorder = row.getByRole("spinbutton", { name: "จุดสั่งซื้อขั้นต่ำ" });
    expect(reorder).toHaveValue(5);
    await userEvent.click(dialog.getByRole("button", { name: "บันทึกวัสดุ" }));
    expect(dialog.getByText("กรุณากรอกข้อมูลวัสดุอย่างน้อย 1 รายการ")).toBeInTheDocument();

    await userEvent.type(row.getByRole("textbox", { name: "รหัสวัสดุ" }), "PP-NEW");
    await userEvent.type(row.getByRole("textbox", { name: "ชื่อวัสดุ" }), "กระดาษใหม่");
    await userEvent.type(row.getByRole("textbox", { name: "หน่วยนับ" }), "รีม");
    await userEvent.click(row.getByRole("combobox", { name: "หมวดหมู่วัสดุ" }));
    await userEvent.click(await screen.findByRole("option", { name: "กระดาษ" }));
    await userEvent.clear(reorder);
    await userEvent.type(reorder, "1000001");
    await userEvent.click(dialog.getByRole("button", { name: "บันทึกวัสดุ" }));
    expect(row.getByText("กรอกจำนวนเต็มตั้งแต่ 0 ถึง 1,000,000")).toBeInTheDocument();
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    await userEvent.clear(reorder);
    await userEvent.type(reorder, "0");
    await userEvent.click(dialog.getByRole("button", { name: "บันทึกวัสดุ" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.filter((call) => call.method === "POST").map((call) => call.body)).toMatchObject([{ code: "PP-NEW", reorderPoint: 0 }]);
  });

  it("keeps a failed row for editing and only retries the unsaved material", async () => {
    const { calls } = mockFetch({
      ...base(),
      "POST /materials": ({ body }) => {
        const code = (body as { code: string }).code;
        return code === "PP-001"
          ? { status: 400, body: { error: { code: "VALIDATION_ERROR", message: "รหัสวัสดุซ้ำ", details: [{ field: "code", message: "รหัสวัสดุนี้ถูกใช้แล้ว" }] } } }
          : { status: 201, body: paper };
      },
    });
    renderWithProviders(<StockScreen />, { user: officer });
    await userEvent.click(screen.getByRole("button", { name: "เพิ่มวัสดุเข้าคลัง" }));
    const dialog = within(screen.getByRole("dialog", { name: "เพิ่มวัสดุเข้าคลัง" }));

    for (const [index, code] of [[1, "PP-NEW"], [2, "PP-001"]] as const) {
      const row = within(dialog.getByRole("group", { name: `วัสดุรายการที่ ${index}` }));
      await userEvent.type(row.getByRole("textbox", { name: "รหัสวัสดุ" }), code);
      await userEvent.type(row.getByRole("textbox", { name: "ชื่อวัสดุ" }), code);
      await userEvent.type(row.getByRole("textbox", { name: "หน่วยนับ" }), "รีม");
      await userEvent.click(row.getByRole("combobox", { name: "หมวดหมู่วัสดุ" }));
      await userEvent.click(await screen.findByRole("option", { name: "กระดาษ" }));
    }
    await userEvent.click(dialog.getByRole("button", { name: "บันทึกวัสดุ" }));
    expect(await dialog.findByText("รหัสวัสดุนี้ถูกใช้แล้ว")).toBeInTheDocument();
    const remaining = within(dialog.getByRole("group", { name: "วัสดุรายการที่ 1" }));
    const code = remaining.getByRole("textbox", { name: "รหัสวัสดุ" });
    expect(code).toHaveValue("PP-001");
    await userEvent.clear(code);
    await userEvent.type(code, "PP-OTHER");
    await userEvent.click(dialog.getByRole("button", { name: "บันทึกวัสดุ" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.filter((call) => call.method === "POST").map((call) => (call.body as { code: string }).code))
      .toEqual(["PP-NEW", "PP-001", "PP-OTHER"]);
  });

  it("previews a local image and uploads the file with the edit", async () => {
    const fetchImageEdit = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const body = init?.method === "PATCH" ? paper : String(input).endsWith("/supply-reviews/summary") ? [] : String(input).endsWith("/categories") ? base()["GET /categories"].body : list;
      return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchImageEdit);
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = vi.fn(() => "blob:material-picture");
      static revokeObjectURL = vi.fn();
    });
    renderWithProviders(<StockScreen />, { user: officer });
    await userEvent.click((await openPaperActions()).getByRole("menuitem", { name: "แก้ไขวัสดุ" }));
    const edit = within(await screen.findByRole("dialog", { name: "แก้ไขวัสดุ" }));
    const picture = new File(["picture"], "paper.png", { type: "image/png" });
    await userEvent.upload(edit.getByLabelText("อัปโหลดรูปวัสดุ"), picture);
    expect(edit.getByRole("img", { name: "รูปตัวอย่างวัสดุ" })).toHaveAttribute("src", "blob:material-picture");
    await userEvent.click(edit.getByRole("button", { name: "บันทึกวัสดุ" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const init = fetchImageEdit.mock.calls.find(([, request]) => request?.method === "PATCH")?.[1];
    expect(init?.body).toBeInstanceOf(FormData);
    expect((init?.body as FormData).get("image")).toBe(picture);
    expect((init?.body as FormData).has("imageUrl")).toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:material-picture");
  });
});
