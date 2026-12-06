import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PurchaseRequestFormScreen } from "./PurchaseRequestFormScreen";
import { MyPurchaseRequestsScreen } from "./MyPurchaseRequestsScreen";
import { OfficerPurchaseRequestsScreen } from "./OfficerPurchaseRequestsScreen";
import { OfficerPurchaseRequestDetailScreen } from "./OfficerPurchaseRequestDetailScreen";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { material, officer, purchaseRequest, requester } from "@/test/fixtures";
import { navState, router } from "@/test/navigation-mock";
import { todayBangkok } from "@/lib/date";

const paper = material({ id: 3, code: "PP-001", name: "กระดาษ A4 80 แกรม", unit: "รีม", balance: 0, available: 0 });
const pen = material({ id: 1 });
const catalogue = { items: [pen, paper], total: 2, page: 1, pageSize: 100 };

function addDays(days: number) {
  const d = new Date(`${todayBangkok()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

describe("PurchaseRequestFormScreen (S-05)", () => {
  it("?materialId= pre-selects the material (in-system mode)", async () => {
    navState.search = new URLSearchParams("materialId=3");
    mockFetch({ "GET /materials": { body: catalogue } });
    renderWithProviders(<PurchaseRequestFormScreen />, { user: requester });
    expect(await screen.findByTestId("selected-material-name")).toHaveTextContent("กระดาษ A4 80 แกรม");
    expect(screen.getByTestId("mode-existing")).toBeChecked();
    expect(screen.getByLabelText(/จำนวน \(รีม\)/)).toBeInTheDocument();
  });

  it("autocomplete searches /materials?q and selects one", async () => {
    const { calls } = mockFetch({ "GET /materials": { body: catalogue } });
    renderWithProviders(<PurchaseRequestFormScreen />, { user: requester });
    await userEvent.type(screen.getByTestId("material-autocomplete"), "กระดาษ");
    await waitFor(() => expect(calls.some((c) => new URLSearchParams(c.search).get("q") === "กระดาษ")).toBe(true));
    // re-query after the debounced request re-rendered the list
    await waitFor(() => expect(screen.getAllByTestId("autocomplete-option")).toHaveLength(2));
    await userEvent.click(screen.getAllByTestId("autocomplete-option")[1]);
    expect(screen.getByTestId("selected-material-name")).toHaveTextContent("กระดาษ A4 80 แกรม");
    await userEvent.click(screen.getByTestId("clear-material"));
    expect(screen.getByTestId("material-autocomplete")).toBeInTheDocument();
  });

  it("existing material: validates, shows a confirm modal summary, then POSTs {materialId,...}", async () => {
    navState.search = new URLSearchParams("materialId=3");
    const { calls } = mockFetch({
      "GET /materials": { body: catalogue },
      "POST /purchase-requests": { status: 201, body: purchaseRequest() },
    });
    renderWithProviders(<PurchaseRequestFormScreen />, { user: requester });
    await screen.findByTestId("selected-material-name");

    // empty required fields
    await userEvent.clear(screen.getByTestId("pr-quantity"));
    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(screen.getByTestId("error-pr-quantity")).toBeInTheDocument();
    expect(screen.getByTestId("error-pr-reason")).toBeInTheDocument();
    expect(screen.getByTestId("error-pr-needed-date")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();

    await userEvent.type(screen.getByTestId("pr-quantity"), "20");
    await userEvent.type(screen.getByTestId("pr-reason"), "กระดาษหมด");
    const date = addDays(10);
    await userEvent.type(screen.getByTestId("pr-needed-date"), date);
    await userEvent.click(screen.getByTestId("pr-submit"));

    const summary = await screen.findByTestId("pr-summary");
    expect(summary).toHaveTextContent("กระดาษ A4 80 แกรม");
    expect(summary).toHaveTextContent("20 รีม");
    expect(summary).toHaveTextContent("กระดาษหมด");
    expect(summary).toHaveTextContent(" 25"); // B.E. year shown (25xx)
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/purchase-requests/mine"));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.body).toEqual({ materialId: 3, quantity: 20, reason: "กระดาษหมด", neededDate: date });
  });

  it("not-in-system material: needs a name (BR-10) and sends materialName/spec/unit", async () => {
    const { calls } = mockFetch({ "POST /purchase-requests": { status: 201, body: purchaseRequest({ materialId: null }) } });
    renderWithProviders(<PurchaseRequestFormScreen />, { user: requester });
    await userEvent.click(screen.getByTestId("mode-new"));
    await userEvent.type(screen.getByTestId("pr-reason"), "ใช้สอน");
    await userEvent.type(screen.getByTestId("pr-needed-date"), addDays(30));
    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(screen.getByTestId("error-pr-material-name")).toBeInTheDocument();

    await userEvent.type(screen.getByTestId("pr-material-name"), "ปากกาเลเซอร์พรีเซนต์");
    await userEvent.type(screen.getByTestId("pr-spec"), "USB-C");
    await userEvent.type(screen.getByTestId("pr-unit"), "อัน");
    await userEvent.click(screen.getByTestId("pr-submit"));
    await userEvent.click(await screen.findByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.method === "POST")!.body).toMatchObject({ materialName: "ปากกาเลเซอร์พรีเซนต์", spec: "USB-C", unit: "อัน", quantity: 1, reason: "ใช้สอน" });
    expect(calls.find((c) => c.method === "POST")!.body).not.toHaveProperty("materialId");
  });

  it("does not allow a past needed date (min attribute + validation)", async () => {
    renderWithProviders(<PurchaseRequestFormScreen />, { user: requester });
    const date = screen.getByTestId("pr-needed-date");
    expect(date).toHaveAttribute("min", todayBangkok());
    await userEvent.click(screen.getByTestId("mode-new"));
    await userEvent.type(screen.getByTestId("pr-material-name"), "ของ");
    await userEvent.type(screen.getByTestId("pr-reason"), "เหตุผล");
    await userEvent.type(date, addDays(-3));
    await userEvent.click(screen.getByTestId("pr-submit"));
    expect(screen.getByTestId("error-pr-needed-date")).toHaveTextContent("ต้องไม่เป็นวันที่ผ่านมาแล้ว");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("400 from the server maps details back to fields", async () => {
    mockFetch({
      "POST /purchase-requests": {
        status: 400,
        body: { error: { code: "VALIDATION_ERROR", message: "ข้อมูลไม่ถูกต้อง", details: [{ field: "reason", message: "กรุณาระบุเหตุผล (เซิร์ฟเวอร์)" }] } },
      },
    });
    renderWithProviders(<PurchaseRequestFormScreen />, { user: requester });
    await userEvent.click(screen.getByTestId("mode-new"));
    await userEvent.type(screen.getByTestId("pr-material-name"), "ของ");
    await userEvent.type(screen.getByTestId("pr-reason"), "x");
    await userEvent.type(screen.getByTestId("pr-needed-date"), addDays(5));
    await userEvent.click(screen.getByTestId("pr-submit"));
    await userEvent.click(await screen.findByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("error-pr-reason")).toHaveTextContent("เซิร์ฟเวอร์");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("MyPurchaseRequestsScreen (S-06)", () => {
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
    expect(within(rows[0]).getByText("มีในระบบ")).toBeInTheDocument();
    expect(within(rows[1]).getByTestId("status-badge")).toHaveTextContent("ดำเนินการเสร็จสิ้น");
    expect(rows[1]).toHaveTextContent("เสร็จเมื่อ 25 พ.ย. 2569");
    expect(within(rows[1]).getByText("ไม่มีในระบบ")).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent("15 ธ.ค. 2569");
  });

  it("empty state", async () => {
    mockFetch({ "GET /purchase-requests/mine": { body: { items: [], total: 0, page: 1, pageSize: 20 } } });
    renderWithProviders(<MyPurchaseRequestsScreen />, { user: requester });
    expect(await screen.findByTestId("empty-state")).toHaveTextContent("ยังไม่มีคำขอจัดซื้อ");
  });
});

describe("Officer purchase requests (S-08)", () => {
  it("list defaults to the pending tab and passes status to the API", async () => {
    const { calls } = mockFetch({ "GET /purchase-requests": { body: { items: [purchaseRequest()], total: 1, page: 1, pageSize: 20 } } });
    renderWithProviders(<OfficerPurchaseRequestsScreen />, { user: officer });
    await screen.findByTestId("purchase-row");
    expect(new URLSearchParams(calls[0].search).get("status")).toBe("PENDING");
    await userEvent.click(screen.getByTestId("tab-ALL"));
    await waitFor(() => expect(calls.length).toBe(2));
    expect(new URLSearchParams(calls[1].search).has("status")).toBe(false);
  });

  it("clicking a row opens the officer detail", async () => {
    mockFetch({ "GET /purchase-requests": { body: { items: [purchaseRequest({ id: 2 })], total: 1, page: 1, pageSize: 20 } } });
    renderWithProviders(<OfficerPurchaseRequestsScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("purchase-row"));
    expect(router.push).toHaveBeenCalledWith("/officer/purchase-requests/2");
  });

  it("detail (in-system, PENDING): shortcut to stock receipt + 'ดำเนินการเสร็จสิ้น' with confirm", async () => {
    navState.params = { id: "2" };
    let status: "PENDING" | "DONE" = "PENDING";
    const { calls } = mockFetch({
      "GET /purchase-requests/2": () => ({ body: purchaseRequest({ status }) }),
      "PATCH /purchase-requests/2/status": () => {
        status = "DONE";
        return { body: purchaseRequest({ status: "DONE", completedAt: "2026-12-06T12:00:00+07:00", completedBy: { id: 3, name: "คุณมานี มีของ" } }) };
      },
    });
    renderWithProviders(<OfficerPurchaseRequestDetailScreen />, { user: officer });
    expect(await screen.findByTestId("go-receive")).toHaveAttribute("href", "/officer/stock?receiveMaterialId=3");
    expect(screen.getByText("มีในระบบ")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("mark-done"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(screen.queryByTestId("mark-done")).toBeNull());
    expect(calls.find((c) => c.method === "PATCH")!.body).toEqual({ status: "DONE" });
    expect(screen.getByTestId("status-badge")).toHaveTextContent("ดำเนินการเสร็จสิ้น");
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

  it("409 on mark-done: shows the message and reloads", async () => {
    navState.params = { id: "2" };
    let status: "PENDING" | "DONE" = "PENDING";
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
