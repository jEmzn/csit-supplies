import { describe, expect, it, vi } from "vitest";
import { pickDate } from "@/test/controls";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PurchaseRequestDialog } from "./PurchaseRequestDialog";
import { MyPurchaseRequestsScreen } from "./MyPurchaseRequestsScreen";
import { MyPurchaseRequestDetailScreen } from "./MyPurchaseRequestDetailScreen";
import { OfficerPurchaseRequestsScreen } from "./OfficerPurchaseRequestsScreen";
import { OfficerPurchaseRequestDetailScreen } from "./OfficerPurchaseRequestDetailScreen";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { material, officer, purchaseRequest, requester } from "@/test/fixtures";
import { navState, router } from "@/test/navigation-mock";
import { todayBangkok } from "@/lib/date";
import { AppShell } from "@/components/layout/AppShell";

const paper = material({ id: 3, code: "PP-001", name: "กระดาษ A4 80 แกรม", unit: "รีม", balance: 0, available: 0 });
const pen = material({ id: 1 });
const catalogue = { items: [pen, paper], total: 2, page: 1, pageSize: 100 };

/** Choose the official type: it needs no room, place or task (no rooms request needed). */
async function fillUsage() {
  await userEvent.click(screen.getByRole("radio", { name: "เพื่อใช้ในงานราชการ" }));
}
const OFFICIAL_USAGE = { requisitionType: "OFFICIAL", roomId: null, otherLocation: null };

function addDays(days: number) {
  const d = new Date(`${todayBangkok()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

describe("PurchaseRequestDialog (S-05)", () => {
  it("locks the material pre-selected by a material ID link", async () => {
    mockFetch({ "GET /materials": { body: catalogue } });
    renderWithProviders(<PurchaseRequestDialog initialMaterialId={3} onClose={() => {}} />, { user: requester });
    expect(await screen.findByTestId("selected-material-name")).toHaveTextContent("กระดาษ A4 80 แกรม");
    expect(screen.getByTestId("selected-material")).toHaveTextContent("PP-001 · หน่วยนับ รีม");
    expect(screen.getByTestId("selected-material-available")).toHaveTextContent("ยอดที่เบิกได้ตอนนี้ 0 รีม");
    expect(screen.queryByTestId("mode-existing")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/จำนวน \(รีม\)/)).toBeInTheDocument();
  });

  it("starts with neither mode selected and keeps a blank search below selected materials", async () => {
    const { calls } = mockFetch({ "GET /materials": { body: catalogue } });
    renderWithProviders(<PurchaseRequestDialog onClose={() => {}} />, { user: requester });
    expect(screen.getByTestId("mode-existing")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("mode-new")).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("material-autocomplete")).not.toBeInTheDocument();
    expect(screen.queryByTestId("pr-quantity")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId("mode-existing"));
    await userEvent.type(screen.getByTestId("material-autocomplete"), "กระดาษ");
    await waitFor(() => expect(calls.some((c) => new URLSearchParams(c.search).get("q") === "กระดาษ")).toBe(true));
    // re-query after the debounced request re-rendered the list
    await waitFor(() => expect(screen.getAllByTestId("autocomplete-option")).toHaveLength(2));
    await userEvent.click(screen.getAllByTestId("autocomplete-option")[1]);
    expect(screen.getByTestId("selected-material-name")).toHaveTextContent("กระดาษ A4 80 แกรม");
    expect(screen.getByTestId("material-autocomplete")).toHaveValue("");
    await userEvent.type(screen.getByTestId("material-autocomplete"), "ปากกา");
    await userEvent.click((await screen.findAllByTestId("autocomplete-option"))[0]);
    const [first, second] = screen.getAllByTestId("selected-material");
    const stepper = within(first).getByTestId("pr-quantity").parentElement!;
    await userEvent.click(within(stepper).getByRole("button", { name: /^เพิ่มจำนวน/ }));
    expect(within(first).getByTestId("pr-quantity")).toHaveValue("2");
    await userEvent.click(within(stepper).getByRole("button", { name: /^ลดจำนวน/ }));
    expect(within(first).getByTestId("pr-quantity")).toHaveValue("1");
    await userEvent.click(within(second).getByTestId("clear-material"));
    expect(screen.getAllByTestId("selected-material")).toHaveLength(1);
    await userEvent.click(within(stepper).getByRole("button", { name: /^ลดจำนวน/ }));
    expect(screen.queryByTestId("selected-material")).not.toBeInTheDocument();
    expect(screen.getByTestId("material-autocomplete")).toHaveValue("");
  });

  it("existing material: validates, shows a confirm modal summary, then POSTs {materialId,...}", async () => {
    const { calls } = mockFetch({
      "GET /materials": { body: catalogue },
      "POST /purchase-requests": { status: 201, body: purchaseRequest() },
    });
    const onClose = vi.fn();
    renderWithProviders(<PurchaseRequestDialog initialMaterial={paper} onClose={onClose} />, { user: requester });
    await screen.findByTestId("selected-material-name");

    // empty required fields
    await userEvent.clear(screen.getByTestId("pr-quantity"));
    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(screen.getByTestId("error-pr-quantity")).toBeInTheDocument();
    expect(screen.getByTestId("error-pr-reason")).toBeInTheDocument();
    expect(screen.getByTestId("error-pr-needed-date")).toBeInTheDocument();
    expect(screen.getByTestId("pr-error-requisition-type")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "แจ้งจัดซื้อเพิ่ม" })).toBeInTheDocument();

    const user = userEvent.setup();
    const quantity = screen.getByTestId("pr-quantity");
    await user.click(quantity);
    await user.paste("a๒ b๐c");
    expect(quantity).toHaveValue("20");
    await userEvent.type(screen.getByTestId("pr-reason"), "กระดาษหมด");
    const date = addDays(10);
    await pickDate("pr-needed-date", date);
    await userEvent.click(screen.getByRole("radio", { name: "เพื่อใช้ในงานราชการ" }));
    // the official type asks for nothing else
    expect(screen.queryByTestId("pr-official-task")).toBeNull();
    expect(screen.queryByTestId("pr-room-select")).toBeNull();
    await userEvent.click(screen.getByTestId("pr-submit"));

    const summary = await screen.findByTestId("pr-summary");
    expect(summary).toHaveTextContent("กระดาษ A4 80 แกรม");
    expect(summary).toHaveTextContent("20 รีม");
    expect(summary).toHaveTextContent("กระดาษหมด");
    expect(summary).toHaveTextContent(" 25"); // B.E. year shown (25xx)
    expect(screen.getByTestId("pr-summary-usage")).toHaveTextContent(/^เพื่อใช้ในงานราชการ$/);
    expect(screen.queryByTestId("pr-outside-catalogue-note")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.body).toEqual({ materialId: 3, quantity: 20, reason: "กระดาษหมด", neededDate: date, ...OFFICIAL_USAGE });
    expect(await screen.findByTestId("toast")).toHaveTextContent("ส่งคำขอจัดซื้อเพิ่มเรียบร้อย");
  });

  it("BR-15: blocks a quantity not more than the available stock, without calling the API", async () => {
    const { calls } = mockFetch({ "POST /purchase-requests": { status: 201, body: purchaseRequest() } });
    const stocked = material({ id: 1, unit: "ด้าม", available: 10 });
    renderWithProviders(<PurchaseRequestDialog initialMaterial={stocked} onClose={() => {}} />, { user: requester });
    await screen.findByTestId("selected-material-name");
    expect(screen.getByTestId("selected-material-available")).toHaveTextContent("ยอดที่เบิกได้ตอนนี้ 10 ด้าม");
    expect(screen.getByText(/ต้องขอจัดซื้อมากกว่า 10 ด้าม/)).toBeInTheDocument();
    await userEvent.clear(screen.getByTestId("pr-quantity"));
    await userEvent.type(screen.getByTestId("pr-quantity"), "5");
    await userEvent.type(screen.getByTestId("pr-reason"), "สำรอง");
    await pickDate("pr-needed-date", addDays(5));
    await fillUsage();
    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(screen.getByTestId("error-pr-quantity")).toHaveTextContent("ยอดที่เบิกได้ยังมี 10 ด้าม จำนวนที่ขอจัดซื้อเพิ่มต้องมากกว่ายอดที่เบิกได้");
    expect(screen.queryByTestId("pr-summary")).toBeNull();
    expect(screen.getByTestId("pr-form-error")).toHaveTextContent("ขอจัดซื้อเพิ่มไม่ได้ เพราะวัสดุบางรายการยังมียอดที่เบิกได้พอ");
    await waitFor(() => expect(screen.getByTestId("pr-quantity")).toHaveFocus());

    await userEvent.clear(screen.getByTestId("pr-quantity"));
    await userEvent.type(screen.getByTestId("pr-quantity"), "11");
    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(await screen.findByTestId("pr-summary")).toHaveTextContent("11 ด้าม");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("not-in-system material: needs a name (BR-10) and sends materialName/spec/unit", async () => {
    const { calls } = mockFetch({ "POST /purchase-requests": { status: 201, body: purchaseRequest({ materialId: null }) } });
    renderWithProviders(<PurchaseRequestDialog onClose={() => {}} />, { user: requester });
    await userEvent.click(screen.getByTestId("mode-new"));
    await userEvent.type(screen.getByTestId("pr-reason"), "ใช้สอน");
    await pickDate("pr-needed-date", addDays(30));
    await fillUsage();
    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(screen.getByTestId("error-pr-material-name")).toBeInTheDocument();

    await userEvent.type(screen.getByTestId("pr-material-name"), "ปากกาเลเซอร์พรีเซนต์");
    await userEvent.type(screen.getByTestId("pr-spec"), "USB-C");
    await userEvent.type(screen.getByTestId("pr-unit"), "อัน");
    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(await screen.findByTestId("pr-outside-catalogue-note")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.method === "POST")!.body).toMatchObject({ materialName: "ปากกาเลเซอร์พรีเซนต์", spec: "USB-C", unit: "อัน", quantity: 1, reason: "ใช้สอน" });
    expect(calls.find((c) => c.method === "POST")!.body).not.toHaveProperty("materialId");
  });

  it("uses a button and blocks past dates in the calendar", async () => {
    renderWithProviders(<PurchaseRequestDialog onClose={() => {}} />, { user: requester });
    const date = screen.getByTestId("pr-needed-date");
    expect(date.tagName).toBe("BUTTON");
    await userEvent.click(date);
    const picker = await screen.findByRole("dialog", { name: "ปฏิทินเลือกวันที่" });
    expect(within(picker).getByRole("button", { name: "เดือนก่อนหน้า" })).toBeDisabled();
    for (const day of picker.querySelectorAll<HTMLButtonElement>("button[data-date]")) {
      if (day.dataset.date! < todayBangkok()) expect(day).toBeDisabled();
    }
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "แจ้งจัดซื้อเพิ่ม" })).toBeInTheDocument();
  });

  it("sends multiple materials together using one reason and needed date", async () => {
    const { calls } = mockFetch({
      "GET /materials": { body: catalogue },
      "POST /purchase-requests": { status: 201, body: purchaseRequest() },
    });
    renderWithProviders(<PurchaseRequestDialog onClose={() => {}} />, { user: requester });
    await userEvent.click(screen.getByTestId("mode-existing"));
    await userEvent.type(screen.getByTestId("material-autocomplete"), paper.code);
    await userEvent.click(await screen.findByRole("option", { name: /กระดาษ A4 80 แกรม/ }));
    await userEvent.click(screen.getByTestId("mode-new"));
    await userEvent.type(screen.getByTestId("pr-material-name"), "กล่องเก็บเอกสาร");
    await userEvent.type(screen.getByTestId("pr-reason"), "ใช้จัดเอกสาร");
    const date = addDays(7);
    await pickDate("pr-needed-date", date);
    await fillUsage();
    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(screen.getByTestId("pr-summary")).toHaveTextContent("กล่องเก็บเอกสาร");
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      materialId: 3,
      quantity: 1,
      reason: "ใช้จัดเอกสาร",
      neededDate: date,
      additionalItems: [{ materialName: "กล่องเก็บเอกสาร", spec: null, unit: null, quantity: 1 }],
      ...OFFICIAL_USAGE,
    }));
  });

  it("keeps a blank new-material editor after adding cards and submits only the added materials", async () => {
    const { calls } = mockFetch({ "POST /purchase-requests": { status: 201, body: purchaseRequest() } });
    renderWithProviders(<PurchaseRequestDialog onClose={() => {}} />, { user: requester });
    expect(screen.queryByTestId("pr-add-new-material")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /วัสดุรายการที่/ })).not.toBeInTheDocument();
    expect(screen.getByTestId("pr-usage").querySelector(":scope > legend")).toHaveTextContent(/^ประเภทการเบิก$/);

    await userEvent.click(screen.getByTestId("mode-new"));
    await userEvent.type(screen.getByTestId("pr-material-name"), "กล่องเก็บเอกสาร");
    await userEvent.click(screen.getByTestId("pr-add-new-material"));
    expect(screen.getByTestId("new-purchase-material")).toHaveTextContent("กล่องเก็บเอกสาร");
    expect(screen.getByTestId("pr-material-name")).toHaveValue("");
    await userEvent.type(screen.getByTestId("pr-material-name"), "ถาดเอกสาร");
    await userEvent.type(screen.getByTestId("pr-unit"), "ใบ");
    await userEvent.click(screen.getByTestId("pr-add-new-material"));
    expect(screen.getAllByTestId("new-purchase-material")).toHaveLength(2);
    expect(screen.getByTestId("pr-material-name")).toHaveValue("");
    expect(screen.getByTestId("pr-unit")).toHaveValue("");
    await userEvent.click(screen.getByRole("button", { name: "เพิ่มจำนวน ถาดเอกสาร" }));

    await userEvent.type(screen.getByTestId("pr-reason"), "ใช้จัดเอกสาร");
    const date = addDays(7);
    await pickDate("pr-needed-date", date);
    await fillUsage();
    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(screen.getByTestId("pr-summary").querySelectorAll("li")).toHaveLength(2);
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      materialName: "กล่องเก็บเอกสาร", spec: null, unit: null, quantity: 1,
      additionalItems: [{ materialName: "ถาดเอกสาร", spec: null, unit: "ใบ", quantity: 2 }],
      reason: "ใช้จัดเอกสาร",
      neededDate: date,
      ...OFFICIAL_USAGE,
    }));
  });

  it("confirm step: 'กลับ' returns to the form, the X closes the whole dialog", async () => {
    mockFetch({});
    const onClose = vi.fn();
    renderWithProviders(<PurchaseRequestDialog onClose={onClose} />, { user: requester });
    await userEvent.click(screen.getByTestId("mode-new"));
    await userEvent.type(screen.getByTestId("pr-material-name"), "กล่องเก็บเอกสาร");
    await userEvent.type(screen.getByTestId("pr-reason"), "ใช้จัดเอกสาร");
    await pickDate("pr-needed-date", addDays(7));
    await fillUsage();
    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(await screen.findByTestId("pr-summary")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("confirm-modal-cancel"));
    expect(await screen.findByTestId("purchase-form")).toBeInTheDocument();
    expect(screen.getByTestId("new-purchase-material")).toHaveTextContent("กล่องเก็บเอกสาร");
    expect(screen.getByTestId("pr-material-name")).toHaveValue("");
    expect(onClose).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(await screen.findByTestId("pr-summary")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "ปิดหน้าต่าง" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("400 from the server maps details back to fields", async () => {
    mockFetch({
      "POST /purchase-requests": {
        status: 400,
        body: { error: { code: "VALIDATION_ERROR", message: "ข้อมูลไม่ถูกต้อง", details: [
          { field: "reason", message: "กรุณาระบุเหตุผล (เซิร์ฟเวอร์)" },
          { field: "requisitionType", message: "กรุณาเลือกประเภทการเบิก (เซิร์ฟเวอร์)" },
        ] } },
      },
    });
    renderWithProviders(<PurchaseRequestDialog onClose={() => {}} />, { user: requester });
    await userEvent.click(screen.getByTestId("mode-new"));
    await userEvent.type(screen.getByTestId("pr-material-name"), "ของ");
    await userEvent.type(screen.getByTestId("pr-reason"), "x");
    await pickDate("pr-needed-date", addDays(5));
    await fillUsage();
    await userEvent.click(screen.getByTestId("pr-submit"));
    await userEvent.click(await screen.findByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("error-pr-reason")).toHaveTextContent("เซิร์ฟเวอร์");
    expect(screen.getByTestId("pr-error-requisition-type")).toHaveTextContent("เซิร์ฟเวอร์");
    expect(screen.getByRole("dialog", { name: "แจ้งจัดซื้อเพิ่ม" })).toBeInTheDocument();
  });
});

describe("MyPurchaseRequestsScreen (S-06)", () => {
  it("opens a grouped requester row and displays each material in its detail", async () => {
    const request = purchaseRequest({
      items: [
        { materialId: 3, materialName: paper.name, spec: null, unit: paper.unit, quantity: 20 },
        { materialId: null, materialName: "กล่องเก็บเอกสาร", spec: null, unit: "ใบ", quantity: 4 },
      ],
    });
    mockFetch({
      "GET /notifications": { body: { items: [], unreadCount: 0 } },
      "GET /purchase-requests/mine": { body: { items: [request], total: 1, page: 1, pageSize: 20 } },
      "GET /purchase-requests/2": { body: request },
      "GET /materials": { body: { ...catalogue, items: [pen, { ...paper, imageUrl: "/materials/PP-001.jpg" }] } },
    });
    const { rerender } = renderWithProviders(<MyPurchaseRequestsScreen />, { user: requester });
    const row = await screen.findByTestId("purchase-row");
    expect(row).toHaveTextContent("และอีก 1 รายการ");
    await userEvent.click(row);
    expect(router.push).toHaveBeenCalledWith("/purchase-requests/2");
    navState.params = { id: "2" };
    navState.pathname = "/purchase-requests/2";
    rerender(<AppShell><MyPurchaseRequestDetailScreen /></AppShell>);
    expect(await screen.findByText("กล่องเก็บเอกสาร")).toBeInTheDocument();
    expect(screen.getAllByTestId("pr-material")).toHaveLength(2);
    const info = within(screen.getByRole("region", { name: "ข้อมูลคำขอจัดซื้อเพิ่ม" }));
    expect(info.getByTestId("status-badge")).toHaveTextContent("รอดำเนินการ");
    expect(info.getByTestId("pr-total-quantity")).toHaveTextContent("24 หน่วย");
    const [catalogued, custom] = screen.getAllByTestId("material-thumbnail");
    const image = await within(catalogued).findByTestId("material-thumbnail-image");
    expect(image).toHaveAttribute("src", "/materials/PP-001.jpg");
    expect(custom.querySelector("svg")).toBeInTheDocument();
    fireEvent.error(image);
    expect(catalogued.querySelector("svg")).toBeInTheDocument();
    expect(screen.queryByTestId("main-nav")).not.toBeInTheDocument();
    const menu = within(screen.getByRole("banner")).getByTestId("requester-header-nav");
    expect(within(menu).getByRole("link", { name: "ประวัติ" })).toHaveAttribute("aria-current", "page");
    const back = info.getByRole("link", { name: "กลับไปรายการ" });
    expect(back).toHaveAttribute("href", "/requisitions/status?tab=purchases");
    expect(back.textContent).toBe("");
    expect(back.closest('[data-slot="card"]')).toContainElement(info.getByRole("heading", { name: "เลขที่คำขอจัดซื้อเพิ่ม PR-0002" }));
    expect(screen.getByRole("list", { name: "สถานะคำขอจัดซื้อเพิ่ม" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "รายการวัสดุ" })).not.toBeInTheDocument();
  });

  it("shows status badges: PENDING yellow, DONE green with completion date", async () => {
    mockFetch({
      "GET /purchase-requests/mine": {
        body: {
          items: [
            purchaseRequest({ id: 2 }),
            purchaseRequest({ id: 1, materialId: null, materialName: "ปากกาไวท์บอร์ด สีดำ", unit: "ด้าม", quantity: 12, status: "DONE", completedAt: "2026-11-25T10:00:00+07:00", completedBy: { id: 3, name: "คุณมานี มีของ" } }),
          ],
          total: 2, page: 1, pageSize: 20,
        },
      },
    });
    renderWithProviders(<MyPurchaseRequestsScreen />, { user: requester });
    const rows = await screen.findAllByTestId("purchase-row");
    expect(within(rows[0]).getByTestId("status-badge")).toHaveTextContent("รอดำเนินการ");
    expect(screen.getByRole("columnheader", { name: "สถานะคำขอจัดซื้อเพิ่ม" })).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent(`${purchaseRequest().materialName} (มีในระบบ)`);
    expect(within(rows[1]).getByTestId("status-badge")).toHaveTextContent("เสร็จสิ้น");
    expect(rows[1]).toHaveTextContent("เสร็จเมื่อ 25 พ.ย. 2569");
    expect(rows[1]).toHaveTextContent("ปากกาไวท์บอร์ด สีดำ (ไม่มีในระบบ)");
    expect(rows[0]).toHaveTextContent("15 ธ.ค. 2569");
  });

  it("empty state", async () => {
    mockFetch({ "GET /purchase-requests/mine": { body: { items: [], total: 0, page: 1, pageSize: 20 } } });
    renderWithProviders(<MyPurchaseRequestsScreen />, { user: requester });
    expect(await screen.findByTestId("empty-state")).toHaveTextContent("ยังไม่มีคำขอจัดซื้อเพิ่ม");
  });
});

describe("Officer purchase requests (S-08)", () => {
  it("filters the workflow statuses and cancelled requests, and counts each group", async () => {
    const pending = purchaseRequest();
    const active = purchaseRequest({ id: 4, status: "IN_PROGRESS", materialName: "แฟ้มเก็บเอกสาร" });
    const done = purchaseRequest({ id: 3, status: "DONE", materialName: "ปากกาดำ" });
    const cancelled = purchaseRequest({ id: 5, status: "CANCELLED", materialName: "ซองเอกสาร", cancelledAt: "2026-12-02T09:00:00+07:00" });
    const requests = [pending, active, done, cancelled];
    const { calls } = mockFetch({
      "GET /notifications": { body: { items: [], unreadCount: 1, unreadByRefType: { REQUISITION: 0, PURCHASE_REQUEST: 1 } } },
      "GET /requisitions": { body: { items: [], total: 0, page: 1, pageSize: 1 } },
      "GET /purchase-requests": ({ url }) => {
        const query = url.searchParams;
        const status = query.get("status");
        const items = requests.filter((request) => !status || request.status === status);
        return { body: { items, total: items.length, page: 1, pageSize: Number(query.get("pageSize")) } };
      },
    });
    navState.pathname = "/officer/purchase-requests";
    const { client } = renderWithProviders(<AppShell><OfficerPurchaseRequestsScreen /></AppShell>, { user: officer });
    await screen.findByTestId("purchase-row");
    expect(screen.getByRole("tab", { name: "รอดำเนินการ", selected: true })).toBeInTheDocument();
    expect(await screen.findByTestId("tab-count-ALL")).toHaveTextContent("3");
    expect(await within(screen.getByTestId("nav-officer-purchases")).findByTestId("nav-item-count")).toHaveTextContent("3");

    await userEvent.click(screen.getByRole("tab", { name: "กำลังดำเนินการ" }));
    expect(await screen.findByText("แฟ้มเก็บเอกสาร")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: "ดำเนินการเสร็จสิ้น" }));
    expect(await screen.findByText("ปากกาดำ")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("tab-count-DONE")).not.toBeInTheDocument());
    expect(screen.getByTestId("tab-count-ALL")).toHaveTextContent("2");
    expect(within(screen.getByTestId("nav-officer-purchases")).getByTestId("nav-item-count")).toHaveTextContent("2");
    await userEvent.click(screen.getByRole("tab", { name: /ยกเลิก/ }));
    expect(await screen.findByText("ซองเอกสาร")).toBeInTheDocument();
    expect(screen.getByTestId("status-badge")).toHaveTextContent("ยกเลิก");
    await userEvent.click(screen.getByTestId("tab-ALL"));
    expect(await screen.findAllByTestId("purchase-row")).toHaveLength(4);
    const listStatuses = calls.map(({ search }) => new URLSearchParams(search))
      .filter((query) => query.get("pageSize") === "20")
      .map((query) => query.get("status"));
    expect(listStatuses).toEqual(["PENDING", "IN_PROGRESS", "DONE", "CANCELLED", null]);

    await userEvent.click(screen.getByTestId("tab-PENDING"));
    requests.push(purchaseRequest({ id: 6, status: "DONE" }));
    await act(async () => { await client.invalidateQueries({ queryKey: ["purchase-requests"] }); });
    expect(await screen.findByTestId("tab-count-DONE")).toHaveTextContent("1");
    expect(screen.getByTestId("tab-count-ALL")).toHaveTextContent("3");
  });

  it("clicking a row opens the officer detail", async () => {
    mockFetch({ "GET /purchase-requests": { body: { items: [purchaseRequest({ id: 2 })], total: 1, page: 1, pageSize: 20 } } });
    renderWithProviders(<OfficerPurchaseRequestsScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("purchase-row"));
    expect(router.push).toHaveBeenCalledWith("/officer/purchase-requests/2");
  });

  it("sends the selected month and search fields and shows the usage location", async () => {
    const item = purchaseRequest({ location: "SC2-201" });
    const { calls } = mockFetch({
      "GET /purchase-requests": { body: { items: [item], total: 1, page: 1, pageSize: 20 } },
    });
    renderWithProviders(<OfficerPurchaseRequestsScreen />, { user: officer });
    expect(within(await screen.findByTestId("purchase-row")).getByRole("cell", { name: "SC2-201" })).toBeVisible();
    expect(screen.getByRole("columnheader", { name: "สถานที่" })).toBeVisible();

    await pickDate("filter-month", "2026-12");
    fireEvent.change(screen.getByLabelText("ผู้แจ้ง", { exact: true }), { target: { value: "สมชาย" } });
    fireEvent.change(screen.getByLabelText("สถานที่", { exact: true }), { target: { value: "sc2" } });
    fireEvent.change(screen.getByLabelText("ชื่อวัสดุ", { exact: true }), { target: { value: "กระดาษ" } });

    await waitFor(() => expect(calls.map(({ search }) => Object.fromEntries(new URLSearchParams(search)))).toContainEqual({
      status: "PENDING", month: "2026-12", requester: "สมชาย", location: "sc2", material: "กระดาษ", page: "1", pageSize: "20",
    }));
  });

  it("advances from pending to in progress to done using each timeline step", async () => {
    navState.params = { id: "2" };
    let record = purchaseRequest();
    const { calls } = mockFetch({
      "GET /purchase-requests/2": () => ({ body: record }),
      "PATCH /purchase-requests/2/status": ({ body }) => {
        const startedBy = { id: 3, name: "คุณมานี มีของ" };
        record = (body as { status: string }).status === "IN_PROGRESS"
          ? { ...record, status: "IN_PROGRESS", startedAt: "2026-12-06T11:00:00+07:00", startedBy }
          : {
            ...record, status: "DONE", completedAt: "2026-12-06T12:00:00+07:00", completedBy: startedBy,
            requisition: { id: 9, number: "REQ-202612-0009", status: "PENDING" },
          };
        return { body: record };
      },
    });
    renderWithProviders(<OfficerPurchaseRequestDetailScreen />, { user: officer });
    expect(await screen.findByText("มีในระบบ")).toBeInTheDocument();
    // DONE records no receipt itself: the officer records it via the shortcut first
    expect(screen.getByTestId("go-receive")).toHaveAttribute("href", "/officer/stock?receiveMaterialId=3");
    expect(screen.getByTestId("pr-usage")).toHaveTextContent("เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม · SC2-201");
    expect(screen.getByTestId("pr-auto-requisition")).toHaveTextContent("สร้างให้เมื่อดำเนินการเสร็จสิ้น");
    const back = screen.getByRole("link", { name: "กลับไปรายการ" });
    expect(back.textContent).toBe("");
    expect(back.closest('[data-slot="card"]')).toContainElement(screen.getByTestId("page-title"));
    expect(screen.queryByTestId("mark-done")).not.toBeInTheDocument();
    await userEvent.click(within(screen.getByTestId("timeline-IN_PROGRESS")).getByRole("button", { name: "เริ่มดำเนินการ" }));
    const finish = await within(screen.getByTestId("timeline-DONE")).findByRole("button", { name: "ดำเนินการเสร็จสิ้น" });
    expect(screen.getByTestId("timeline-IN_PROGRESS")).toHaveAttribute("aria-current", "step");
    expect(screen.getByTestId("timeline-IN_PROGRESS")).toHaveTextContent("คุณมานี มีของ");
    await userEvent.click(finish);
    expect(screen.getByText(/ในชื่อผู้เบิกให้อัตโนมัติ$/)).toBeInTheDocument();
    expect(screen.queryByText(/จองยอด/)).toBeNull();
    expect(screen.getByTestId("confirm-modal-confirm")).toHaveTextContent(/^ยืนยัน$/);
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("pr-requisition-link")).toHaveAttribute("href", "/officer/requisitions/9");
    expect(screen.getByTestId("pr-requisition-link")).toHaveTextContent("REQ-202612-0009 (ยังไม่ได้จัดเตรียม)");
    expect(calls.filter((c) => c.method === "PATCH").map((c) => c.body)).toEqual([{ status: "IN_PROGRESS" }, { status: "DONE" }]);
    expect(screen.getByTestId("status-badge")).toHaveTextContent("เสร็จสิ้น");
    expect(screen.queryByTestId("toast")).not.toBeInTheDocument();
  });

  it("detail (not in system): no receipt shortcut; DONE: no action buttons", async () => {
    navState.params = { id: "5" };
    mockFetch({ "GET /purchase-requests/5": { body: purchaseRequest({ id: 5, materialId: null, status: "DONE", completedAt: "2026-12-06T12:00:00+07:00" }) } });
    renderWithProviders(<OfficerPurchaseRequestDetailScreen />, { user: officer });
    await screen.findByTestId("pr-material");
    expect(screen.queryByTestId("go-receive")).toBeNull();
    expect(screen.queryByTestId("mark-done")).toBeNull();
    expect(screen.getByText("ไม่มีในระบบ")).toBeInTheDocument();
  });

  it("DONE is disabled while the requested quantity is not in stock, listing what is short", async () => {
    navState.params = { id: "2" };
    let shortages = [{ materialId: 3, materialName: "กระดาษ A4 80 แกรม", requestedQty: 20, available: 4 }];
    const { calls } = mockFetch({
      "GET /purchase-requests/2": () => ({ body: purchaseRequest({ status: "IN_PROGRESS", completionShortages: shortages }) }),
    });
    const { client } = renderWithProviders(<OfficerPurchaseRequestDetailScreen />, { user: officer });
    const finish = await screen.findByTestId("mark-done");
    expect(finish).toBeDisabled();
    expect(screen.getByTestId("completion-shortages")).toHaveTextContent("กระดาษ A4 80 แกรม: จำนวนที่ขอ 20 · ยอดที่เบิกได้ 4");
    expect(screen.getByTestId("go-receive")).toBeInTheDocument();

    // after the officer records the receipt the detail reloads without shortages
    shortages = [];
    await client.invalidateQueries();
    await waitFor(() => expect(screen.getByTestId("mark-done")).toBeEnabled());
    expect(screen.queryByTestId("completion-shortages")).toBeNull();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("409 on mark-done: shows the message and reloads", async () => {
    navState.params = { id: "2" };
    let status: "IN_PROGRESS" | "DONE" = "IN_PROGRESS";
    mockFetch({
      "GET /purchase-requests/2": () => ({ body: purchaseRequest({ status }) }),
      "PATCH /purchase-requests/2/status": () => {
        status = "DONE";
        return { status: 409, body: { error: { code: "INVALID_STATUS_TRANSITION", message: "คำขอนี้ดำเนินการเสร็จสิ้นแล้ว" } } };
      },
    });
    renderWithProviders(<OfficerPurchaseRequestDetailScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("mark-done"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("status-notice")).toHaveTextContent("คำขอนี้ดำเนินการเสร็จสิ้นแล้ว");
    await waitFor(() => expect(screen.queryByTestId("mark-done")).toBeNull());
  });
});

describe("Requester cancels a purchase request (BR-16)", () => {
  it.each([
    ["PENDING", true],
    ["IN_PROGRESS", false],
    ["DONE", false],
    ["CANCELLED", false],
  ] as const)("%s -> cancel button visible: %s", async (status, visible) => {
    mockFetch({ "GET /purchase-requests/2": { body: purchaseRequest({ status }) } });
    navState.params = { id: "2" };
    renderWithProviders(<MyPurchaseRequestDetailScreen />, { user: requester });
    await screen.findByTestId("timeline");
    expect(screen.queryByTestId("cancel-purchase-request") !== null).toBe(visible);
  });

  it("confirm -> POST cancel -> cancelled badge, cancelled timeline step, no waiting requisition", async () => {
    let current = purchaseRequest();
    const cancelledAt = "2026-12-02T09:00:00+07:00";
    const { calls } = mockFetch({
      "GET /purchase-requests/2": () => ({ body: current }),
      "POST /purchase-requests/2/cancel": () => {
        current = purchaseRequest({ status: "CANCELLED", cancelledAt });
        return { body: current };
      },
    });
    navState.params = { id: "2" };
    renderWithProviders(<MyPurchaseRequestDetailScreen />, { user: requester });
    expect(await screen.findByTestId("pr-auto-requisition")).toHaveTextContent("สร้างให้เมื่อดำเนินการเสร็จสิ้น");
    await userEvent.click(screen.getByTestId("cancel-purchase-request"));
    expect(screen.getByRole("dialog")).toHaveTextContent("ยืนยันการยกเลิกคำขอจัดซื้อเพิ่ม PR-0002?");
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.path === "/purchase-requests/2/cancel")).toBe(true));
    await waitFor(() => expect(screen.getByTestId("status-badge")).toHaveTextContent("ยกเลิก"));
    expect(screen.queryByTestId("cancel-purchase-request")).toBeNull();
    expect(screen.getByTestId("toast")).toHaveTextContent("ยกเลิกคำขอจัดซื้อเพิ่ม PR-0002 เรียบร้อย");
    expect(screen.getByTestId("timeline-CANCELLED")).toHaveAttribute("data-tone", "cancel");
    expect(screen.getByTestId("timeline-CANCELLED")).toHaveTextContent("อ.สมชาย ใจดี");
    expect(screen.queryByTestId("timeline-IN_PROGRESS")).toBeNull();
    expect(screen.getByTestId("pr-auto-requisition")).toHaveTextContent("ไม่ได้สร้าง");
  });

  it("cancel 409 (officer started first): shows the reason and reloads the new status", async () => {
    let current = purchaseRequest();
    const message = "ไม่สามารถยกเลิกได้ เนื่องจากเจ้าหน้าที่พัสดุเริ่มดำเนินการคำขอนี้แล้ว";
    mockFetch({
      "GET /purchase-requests/2": () => ({ body: current }),
      "POST /purchase-requests/2/cancel": () => {
        current = purchaseRequest({ status: "IN_PROGRESS", startedAt: "2026-12-02T09:00:00+07:00" });
        return { status: 409, body: { error: { code: "INVALID_STATUS_TRANSITION", message } } };
      },
    });
    navState.params = { id: "2" };
    renderWithProviders(<MyPurchaseRequestDetailScreen />, { user: requester });
    await userEvent.click(await screen.findByTestId("cancel-purchase-request"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("cancel-notice")).toHaveTextContent(message);
    await waitFor(() => expect(screen.getByTestId("status-badge")).toHaveTextContent("กำลังดำเนินการ"));
    expect(screen.queryByTestId("cancel-purchase-request")).toBeNull();
  });
});
