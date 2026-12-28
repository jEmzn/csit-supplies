import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MyRequisitionDetailScreen } from "./MyRequisitionDetailScreen";
import { OfficerRequisitionDetailScreen } from "./OfficerRequisitionDetailScreen";
import { OfficerRequisitionPdfAction } from "./OfficerRequisitionPdfDialog";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { deliveryRequisition, material, officer, requester, requisition } from "@/test/fixtures";
import { navState } from "@/test/navigation-mock";
import type { RequisitionStatus } from "@/api/types";
import { AppShell } from "@/components/layout/AppShell";

vi.mock("./RequisitionPdfPages", () => ({ default: () => <div>หน้าตัวอย่าง</div> }));

const materials = { items: [material({ id: 1, balance: 30, available: 28, imageUrl: "/materials/ST-001.jpg" }), material({ id: 4, code: "ST-004", name: "แปรงลบกระดานไวท์บอร์ด", unit: "อัน", balance: 8, available: 8 })], total: 2, page: 1, pageSize: 100 };

function withStatus(status: RequisitionStatus) {
  const acknowledged = status === "ACKNOWLEDGED" || status === "PREPARED";
  return requisition({
    status,
    acknowledgedAt: acknowledged ? "2026-12-06T09:45:00+07:00" : null,
    acknowledgedBy: acknowledged ? { id: 3, name: "คุณมานี มีของ" } : null,
    fundSource: acknowledged ? "REVENUE" : null,
    preparedAt: status === "PREPARED" ? "2026-12-06T14:00:00+07:00" : null,
    preparedBy: status === "PREPARED" ? { id: 3, name: "คุณมานี มีของ" } : null,
    cancelledAt: status === "CANCELLED" ? "2026-12-06T10:00:00+07:00" : null,
    items: requisition().items.map((i) => ({ ...i, issuedQty: acknowledged ? i.requestedQty : null })),
  });
}

function routes(status: RequisitionStatus) {
  navState.params = { id: "7" };
  return mockFetch({
    "GET /notifications": { body: { items: [], unreadCount: 0 } },
    "GET /requisitions/7": { body: withStatus(status) },
    "GET /materials": { body: materials },
  });
}

describe("requester detail (S-04): button visibility per status", () => {
  it.each([
    ["PENDING", true],
    ["ACKNOWLEDGED", false],
    ["PREPARED", false],
    ["CANCELLED", false],
  ] as const)("%s -> cancel button visible: %s", async (status, visible) => {
    routes(status);
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    await screen.findByTestId("timeline");
    if (visible) {
      expect(within(screen.getByTestId("timeline-submitted")).getByRole("button", { name: "ยกเลิก" })).toBeVisible();
    } else {
      expect(screen.queryByTestId("cancel-requisition")).toBeNull();
    }
    // a requester never sees officer actions
    expect(screen.queryByTestId("acknowledge")).toBeNull();
    expect(screen.queryByTestId("prepare")).toBeNull();
  });

  it("a requisition created from a purchase request links back to it (requester and officer paths)", async () => {
    navState.params = { id: "7" };
    mockFetch({
      "GET /notifications": { body: { items: [], unreadCount: 0 } },
      "GET /requisitions/7": { body: { ...withStatus("PENDING"), purchaseRequestId: 2 } },
      "GET /materials": { body: materials },
    });
    const { unmount } = renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    expect(await screen.findByTestId("req-source-purchase")).toHaveAttribute("href", "/purchase-requests/2");
    expect(screen.getByTestId("req-source-purchase")).toHaveTextContent("PR-0002");
    unmount();
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    expect(await screen.findByTestId("req-source-purchase")).toHaveAttribute("href", "/officer/purchase-requests/2");
  });

  it("a requisition made by the requester has no purchase request link", async () => {
    routes("PENDING");
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    await screen.findByTestId("timeline");
    expect(screen.queryByTestId("req-source-purchase")).toBeNull();
  });

  it("shows a single disbursed quantity column and the timeline time", async () => {
    routes("ACKNOWLEDGED");
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    const rows = await screen.findAllByTestId("item-row");
    expect(rows).toHaveLength(2);
    const leadingCell = within(rows[0]).getAllByRole("cell")[0];
    expect(await within(leadingCell).findByTestId("material-thumbnail-image")).toHaveAttribute("src", "/materials/ST-001.jpg");
    const table = within(screen.getByTestId("items-table"));
    expect(table.getByRole("columnheader", { name: "จำนวนที่เบิกจ่าย" })).toBeVisible();
    expect(table.queryByRole("columnheader", { name: "จำนวนที่ขอเบิก" })).not.toBeInTheDocument();
    expect(table.queryByRole("columnheader", { name: "จำนวนที่จ่ายจริง" })).not.toBeInTheDocument();
    expect(within(rows[0]).getByTestId("issued-qty")).toHaveTextContent("2");
    expect(within(screen.getByTestId("timeline-ack")).getByText("6 ธ.ค. 2569 09:45 น.")).toBeVisible();
    expect(screen.getByTestId("timeline-ack")).not.toHaveTextContent("คุณมานี มีของ");
    expect(screen.getByTestId("timeline-ack")).toHaveAttribute("data-tone", "done");
    expect(screen.getByTestId("timeline-prepared")).toHaveAttribute("data-tone", "todo");
    const info = within(screen.getByRole("region", { name: "ข้อมูลใบเบิกวัสดุ" }));
    expect(info.getByTestId("status-badge")).toHaveTextContent("กำลังจัดเตรียม");
    expect(info.getByTestId("req-item-count")).toHaveTextContent("2");
    expect(info.getByTestId("req-requested-total")).toHaveTextContent("3 หน่วย");
    expect(info.getByTestId("req-issued-total")).toHaveTextContent("3 หน่วย");
  });

  it("PENDING: issued quantity is shown as 'รอรับทราบ' (null), never as a raw value", async () => {
    routes("PENDING");
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    const rows = await screen.findAllByTestId("item-row");
    expect(within(rows[0]).getByTestId("issued-qty")).toHaveTextContent("รอรับทราบ");
    expect(screen.queryByTestId("req-issued-total")).not.toBeInTheDocument();
  });

  it("keeps the requester header and renders the back links at the appropriate breakpoints", async () => {
    routes("CANCELLED");
    navState.pathname = "/requisitions/7";
    renderWithProviders(<AppShell><MyRequisitionDetailScreen /></AppShell>, { user: requester });
    expect(await screen.findByTestId("timeline-cancelled")).toHaveTextContent("ยกเลิกใบเบิกวัสดุ");
    expect(screen.queryByTestId("timeline-ack")).toBeNull();
    expect(screen.queryByTestId("main-nav")).not.toBeInTheDocument();
    const menu = within(screen.getByRole("banner")).getByTestId("requester-header-nav");
    expect(within(menu).getByRole("link", { name: "ประวัติ" })).toHaveAttribute("aria-current", "page");
    const info = within(screen.getByRole("region", { name: "ข้อมูลใบเบิกวัสดุ" }));
    const statusCard = screen.getByTestId("timeline").closest<HTMLElement>('[data-slot="card"]')!;
    const backLabel = "กลับไปใบเบิกวัสดุของฉัน";
    const back = info.getByRole("link", { name: backLabel });
    const mobileBack = within(statusCard).getByRole("link", { name: backLabel });
    expect(back.parentElement).toHaveClass("hidden", "md:flex");
    expect(mobileBack.parentElement).toHaveClass("md:hidden");
    expect(mobileBack).toHaveAttribute("href", "/requisitions/status");
    expect(info.getByRole("heading", { name: "ข้อมูลใบเบิกวัสดุ" })).toBeVisible();
    const number = info.getByTestId("req-number");
    expect(number.tagName).toBe("DD");
    expect(number.previousElementSibling).toHaveTextContent("เลขที่ใบเบิกวัสดุ");
    expect(screen.getByTestId("items-table").closest('[data-slot="card"]')).toBeNull();
    expect(screen.getByRole("main").parentElement).toContainElement(screen.getByRole("contentinfo"));
    expect(screen.getByRole("main").parentElement).toHaveClass("overflow-auto");
    expect(back).toHaveAttribute("href", "/requisitions/status");
    expect(back.textContent).toBe("");
    expect(screen.queryByRole("heading", { name: "รายการวัสดุ" })).not.toBeInTheDocument();
  });

  it("offers pickup globally, then still allows pickup from the detail after choosing to wait", async () => {
    navState.params = { id: "7" };
    navState.pathname = "/requisitions/7";
    let waiting = true;
    let pickedUp = false;
    mockFetch({
      "GET /notifications": { body: { items: [], unreadCount: 0 } },
      "GET /requisitions/mine/pickup-offers": () => ({ body: waiting ? [{ id: 7, number: "REQ-202612-0002" }] : [] }),
      "GET /requisitions/7": () => ({ body: pickedUp ? withStatus("PREPARED") : deliveryRequisition() }),
      "POST /requisitions/7/pickup-offer/dismiss": () => {
        waiting = false;
        return { status: 204 };
      },
      "POST /requisitions/7/pickup": () => {
        pickedUp = true;
        return { body: withStatus("PREPARED") };
      },
      "GET /materials": { body: materials },
    });
    renderWithProviders(<AppShell><MyRequisitionDetailScreen /></AppShell>, { user: requester });

    const offer = await screen.findByRole("alertdialog", { name: "ยังไม่มีผู้จัดส่งรับงาน" });
    expect(offer).toHaveTextContent("REQ-202612-0002");
    await userEvent.click(within(offer).getByRole("button", { name: "รอจัดส่งต่อ" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    await userEvent.click(await screen.findByTestId("switch-to-pickup"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(screen.queryByTestId("switch-to-pickup")).not.toBeInTheDocument());
    expect(screen.getByTestId("toast")).toHaveTextContent("เปลี่ยนเป็นมารับเองแล้ว");
  });

  it("cancel flow: confirm modal -> POST cancel -> status becomes cancelled", async () => {
    let status: RequisitionStatus = "PENDING";
    const { calls } = mockFetch({
      "GET /requisitions/7": () => ({ body: withStatus(status) }),
      "POST /requisitions/7/cancel": () => {
        status = "CANCELLED";
        return { body: withStatus("CANCELLED") };
      },
    });
    navState.params = { id: "7" };
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    await userEvent.click(await screen.findByTestId("cancel-requisition"));
    expect(screen.getByRole("dialog")).toHaveTextContent("ยืนยันการยกเลิกใบเบิกวัสดุ REQ-202612-0002?");
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.path === "/requisitions/7/cancel")).toBe(true));
    await waitFor(() => expect(screen.getByTestId("status-badge")).toHaveTextContent("ยกเลิก"));
    expect(screen.queryByTestId("cancel-requisition")).toBeNull();
    expect(screen.queryByTestId("toast")).not.toBeInTheDocument();
  });

  it("cancel 409 (officer acknowledged first): shows the message and reloads the new status", async () => {
    let status: RequisitionStatus = "PENDING";
    mockFetch({
      "GET /requisitions/7": () => ({ body: withStatus(status) }),
      "POST /requisitions/7/cancel": () => {
        status = "ACKNOWLEDGED";
        return { status: 409, body: { error: { code: "INVALID_STATUS_TRANSITION", message: "ไม่สามารถยกเลิกได้ เนื่องจากเจ้าหน้าที่พัสดุรับทราบใบเบิกนี้แล้ว" } } };
      },
    });
    navState.params = { id: "7" };
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    await userEvent.click(await screen.findByTestId("cancel-requisition"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("cancel-notice")).toHaveTextContent("ไม่สามารถยกเลิกได้ เนื่องจากเจ้าหน้าที่พัสดุรับทราบใบเบิกนี้แล้ว");
    await waitFor(() => expect(screen.getByTestId("status-badge")).toHaveTextContent("กำลังจัดเตรียม"));
    expect(screen.queryByTestId("cancel-requisition")).toBeNull();
  });

  it("shows 'ไม่พบข้อมูล' for a 404", async () => {
    navState.params = { id: "99" };
    mockFetch({ "GET /requisitions/99": { status: 404, body: { error: { code: "NOT_FOUND", message: "ไม่พบข้อมูล" } } } });
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    expect(await screen.findByTestId("error-state")).toHaveTextContent("ไม่พบข้อมูล");
  });
});

describe("officer detail (S-07): button visibility per status", () => {
  it.each([
    ["PENDING", { acknowledge: true, prepare: false }],
    ["ACKNOWLEDGED", { acknowledge: false, prepare: true }],
    ["PREPARED", { acknowledge: false, prepare: false }],
    ["CANCELLED", { acknowledge: false, prepare: false }],
  ] as const)("%s -> %o", async (status, expected) => {
    routes(status);
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    await screen.findByTestId("timeline");
    expect(screen.queryByTestId("acknowledge") !== null).toBe(expected.acknowledge);
    expect(screen.queryByTestId("prepare") !== null).toBe(expected.prepare);
    const pdf = screen.queryByTestId("export-requisition-pdf");
    if (status === "PREPARED") expect(pdf).toHaveAttribute("aria-haspopup", "dialog");
    else expect(pdf).not.toBeInTheDocument();
    expect(screen.queryByTestId("cancel-requisition")).toBeNull();
    const info = within(screen.getByRole("region", { name: "ข้อมูลใบเบิกวัสดุ" }));
    const back = info.getByRole("link", { name: "กลับไปรายการใบเบิกวัสดุ" });
    expect(back.closest('[data-slot="card"]')).toContainElement(info.getByTestId("req-number"));
    expect(back).toHaveAttribute("href", "/officer/requisitions");
    expect(back.textContent).toBe("");
    if (expected.acknowledge) {
      expect(screen.getByTestId("timeline-submitted")).toHaveAttribute("aria-current", "step");
      const step = within(screen.getByTestId("timeline-ack"));
      expect(step.getByText("กำลังจัดเตรียม")).toBeInTheDocument();
      expect(step.getByRole("button", { name: "รับทราบใบเบิก" })).toBeVisible();
    }
    if (expected.prepare) {
      expect(screen.getByTestId("timeline-ack")).toHaveAttribute("aria-current", "step");
      expect(within(screen.getByTestId("timeline-prepared")).getByRole("button", { name: "จัดเตรียมเสร็จสิ้น" })).toBeVisible();
    }
  });

  it("links to signature settings when the PDF preview cannot be generated", async () => {
    const { calls } = mockFetch({
      "GET /requisitions/7/pdf": {
        status: 409,
        body: { error: { code: "INVALID_STATUS_TRANSITION", message: "กรุณาตั้งค่าลายเซ็นก่อนส่งออก PDF" } },
      },
    });
    renderWithProviders(<OfficerRequisitionPdfAction id={7} number="REQ-202612-0007" />, { user: officer });
    await userEvent.click(screen.getByRole("button", { name: "ส่งออก PDF" }));
    expect(await screen.findByRole("link", { name: "จัดการลายเซ็น" })).toHaveAttribute("href", "/officer/requisition-signatures");
    expect(screen.getByRole("alert")).toHaveTextContent("กรุณาตั้งค่าลายเซ็นก่อนส่งออก PDF");
    expect(calls.map((call) => call.method)).toEqual(["GET"]);
  });

  it("loads the PDF preview before sending a save request", async () => {
    const revision = "a".repeat(64);
    const requests = vi.fn<typeof fetch>().mockImplementation(async () => new Response("%PDF-", {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="REQ-202612-0007.pdf"',
        "X-Document-Revision": revision,
      },
    }));
    vi.stubGlobal("fetch", requests);
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = vi.fn(() => "blob:requisition-preview");
      static revokeObjectURL = vi.fn();
    });
    const save = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    renderWithProviders(<OfficerRequisitionPdfAction id={7} number="REQ-202612-0007" />, { user: officer });
    expect(requests).not.toHaveBeenCalled();

    const trigger = screen.getByRole("button", { name: "ส่งออก PDF" });
    await userEvent.click(trigger);
    const preview = await screen.findByRole("dialog", { name: "เลขที่ใบเบิกวัสดุ REQ-202612-0007" });
    const scrollArea = await within(preview).findByRole("region", { name: "ใบเบิก PDF" });
    expect(scrollArea).toHaveClass("overflow-y-auto");
    expect(await within(scrollArea).findByText("หน้าตัวอย่าง")).toBeInTheDocument();
    expect(within(preview).getByRole("link", { name: "เปิดในแท็บใหม่" })).toHaveAttribute("href", "blob:requisition-preview");
    expect(requests.mock.calls.map(([, init]) => init?.method)).toEqual(["GET"]);
    expect(save).not.toHaveBeenCalled();

    await userEvent.click(within(preview).getByRole("button", { name: "บันทึก PDF" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(requests.mock.calls[1][1]).toMatchObject({ method: "POST", body: JSON.stringify({ revision }) });
    await userEvent.click(within(preview).getByRole("button", { name: "ปิดหน้าต่าง" }));
    await waitFor(() => expect(preview).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("shows requested quantities as read-only before acknowledgment, with current stock balances", async () => {
    routes("PENDING");
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    const quantities = await screen.findAllByTestId("issued-qty");
    expect(quantities.map((qty) => qty.textContent)).toEqual(["2", "1"]);
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
    expect(screen.queryByTestId("status-badge")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByTestId("current-balance")[0]).toHaveTextContent("30"));
    expect(screen.getAllByTestId("current-balance")[1]).toHaveTextContent("8");
  });

  it("opens the place dropdown outside the detail layout and saves the selected place", async () => {
    let current = withStatus("PENDING");
    navState.params = { id: "7" };
    const { calls } = mockFetch({
      "GET /requisitions/7": () => ({ body: current }),
      "GET /materials": { body: materials },
      "GET /rooms": { body: [{ id: 1, name: "SC2-201" }, { id: 2, name: "SC2-202" }] },
      "PATCH /requisitions/7/location": () => {
        current = { ...current, room: { id: 2, name: "SC2-202" }, location: "SC2-202" };
        return { body: current };
      },
    });
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    const edit = await screen.findByRole("button", { name: "แก้ไขสถานที่ใช้งาน" });
    await userEvent.click(edit);
    const list = await screen.findByRole("listbox");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(await within(list).findByRole("option", { name: "SC2-202" }));
    const form = screen.getByRole("form", { name: "แก้ไขสถานที่ใช้งาน" });
    expect(screen.getByTestId("req-location")).not.toContainElement(form);
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
    await userEvent.click(within(form).getByRole("button", { name: "บันทึก" }));
    await waitFor(() => expect(screen.getByTestId("req-location")).toHaveTextContent("SC2-202"));
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({ roomId: 2, otherLocation: null });
    expect(screen.queryByTestId("toast")).not.toBeInTheDocument();
    await waitFor(() => expect(edit).toHaveFocus());
  });

  it("acknowledges with the requested quantity on each item after confirmation", async () => {
    let status: RequisitionStatus = "PENDING";
    const { calls } = mockFetch({
      "GET /requisitions/7": () => ({ body: withStatus(status) }),
      "GET /materials": { body: materials },
      "POST /requisitions/7/acknowledge": () => {
        status = "ACKNOWLEDGED";
        return { body: withStatus("ACKNOWLEDGED") };
      },
    });
    navState.params = { id: "7" };
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("acknowledge"));
    expect(screen.getByTestId("ack-summary")).toHaveTextContent("2 ด้าม");
    // the officer must pick the fund source before confirming
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(screen.getByTestId("ack-fund-error")).toHaveTextContent("กรุณาเลือกแหล่งเงิน");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    await userEvent.click(screen.getByTestId("ack-fund-REVENUE"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));

    await waitFor(() => expect(screen.getByTestId("timeline-ack")).toHaveAttribute("aria-current", "step"));
    const post = calls.find((c) => c.method === "POST" && c.path === "/requisitions/7/acknowledge");
    expect(post?.body).toEqual({ fundSource: "REVENUE", items: [{ materialId: 1, issuedQty: 2 }, { materialId: 4, issuedQty: 1 }] });
    expect(screen.getByTestId("req-fund-source")).toHaveTextContent("เงินรายได้");
    expect(await screen.findByTestId("prepare")).toBeInTheDocument();
    expect(screen.queryByTestId("acknowledge")).toBeNull();
  });

  it("rejects an insufficient fund and submits the selected split for each material", async () => {
    navState.params = { id: "7" };
    const { calls } = mockFetch({
      "GET /requisitions/7": { body: withStatus("PENDING") },
      "GET /materials": { body: {
        ...materials,
        items: [
          { ...materials.items[0], fundBalances: { STATE_BUDGET: 1, REVENUE: 29 } },
          { ...materials.items[1], fundBalances: { STATE_BUDGET: 8, REVENUE: 0 } },
        ],
      } },
      "POST /requisitions/7/acknowledge": { body: withStatus("ACKNOWLEDGED") },
    });
    const user = userEvent.setup();
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    await user.click(await screen.findByTestId("acknowledge"));
    await user.click(screen.getByTestId("ack-fund-STATE_BUDGET"));
    await user.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("ack-fund-error")).toHaveTextContent("มียอดจากงบประมาณแผ่นดินเหลือ 1");
    expect(calls.some((call) => call.method === "POST")).toBe(false);

    await user.click(screen.getByTestId("ack-fund-MIXED"));
    const fields = within(screen.getByRole("dialog")).getAllByRole("textbox");
    for (const field of fields) {
      await user.clear(field);
      await user.type(field, "1");
    }
    await user.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      items: [
        { materialId: 1, issuedQty: 2, stateBudgetQty: 1 },
        { materialId: 4, issuedQty: 1, stateBudgetQty: 1 },
      ],
    }));
  });

  it("forgets the fund source and its error when the acknowledge dialog is cancelled", async () => {
    routes("PENDING");
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("acknowledge"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(screen.getByTestId("ack-fund-error")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("ack-fund-REVENUE"));
    await userEvent.click(screen.getByRole("button", { name: "กลับ" }));
    await userEvent.click(screen.getByTestId("acknowledge"));
    expect(screen.queryByTestId("ack-fund-error")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("ack-fund-source")).queryByRole("radio", { checked: true })).not.toBeInTheDocument();
  });

  it("acknowledge 409 (already cancelled): shows the message and reloads", async () => {
    let status: RequisitionStatus = "PENDING";
    mockFetch({
      "GET /requisitions/7": () => ({ body: withStatus(status) }),
      "GET /materials": { body: materials },
      "POST /requisitions/7/acknowledge": () => {
        status = "CANCELLED";
        return { status: 409, body: { error: { code: "INVALID_STATUS_TRANSITION", message: "ผู้เบิกยกเลิกใบเบิกวัสดุนี้แล้ว" } } };
      },
    });
    navState.params = { id: "7" };
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("acknowledge"));
    await userEvent.click(screen.getByTestId("ack-fund-STATE_BUDGET"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("status-notice")).toHaveTextContent("ผู้เบิกยกเลิกใบเบิกวัสดุนี้แล้ว");
    await waitFor(() => expect(screen.getByTestId("timeline-cancelled")).toHaveAttribute("aria-current", "step"));
    expect(screen.queryByTestId("acknowledge")).toBeNull();
  });

  it("acknowledge 400: shows the server validation message", async () => {
    mockFetch({
      "GET /requisitions/7": () => ({ body: withStatus("PENDING") }),
      "GET /materials": { body: materials },
      "POST /requisitions/7/acknowledge": {
        status: 400,
        body: { error: { code: "VALIDATION_ERROR", message: "ข้อมูลไม่ถูกต้อง", details: [{ field: "items[1].issuedQty", message: "จ่ายเกินจำนวนที่ขอ" }] } },
      },
    });
    navState.params = { id: "7" };
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("acknowledge"));
    await userEvent.click(screen.getByTestId("ack-fund-STATE_BUDGET"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("status-notice")).toHaveTextContent("จ่ายเกินจำนวนที่ขอ");
  });

  it("prepare: confirm modal then POST", async () => {
    let status: RequisitionStatus = "ACKNOWLEDGED";
    const { calls } = mockFetch({
      "GET /requisitions/7": () => ({ body: withStatus(status) }),
      "GET /materials": { body: materials },
      "POST /requisitions/7/prepare": () => {
        status = "PREPARED";
        return { body: withStatus("PREPARED") };
      },
    });
    navState.params = { id: "7" };
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("prepare"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(calls.some((c) => c.path === "/requisitions/7/prepare" && c.method === "POST")).toBe(true));
    await waitFor(() => expect(screen.getByTestId("timeline-prepared")).toHaveAttribute("aria-current", "step"));
    expect(screen.queryByTestId("prepare")).toBeNull();
  });
});

describe("officer detail: delivery requisition (UC-06 → UC-10)", () => {
  it("keeps preparation marked complete and links to delivery tracking after handoff", async () => {
    const ready = deliveryRequisition({ status: "OUT_FOR_DELIVERY" });
    navState.params = { id: "7" };
    mockFetch({
      "GET /notifications": { body: { items: [], unreadCount: 0 } },
      "GET /requisitions/7": { body: ready },
      "GET /materials": { body: materials },
    });
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    const prepared = await screen.findByTestId("timeline-prepared");
    expect(prepared).toHaveTextContent("จัดเตรียมเสร็จสิ้น");
    expect(prepared).toHaveAttribute("aria-current", "step");
    expect(screen.queryByTestId("timeline-out")).not.toBeInTheDocument();
    expect(screen.queryByTestId("delivery-details")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ดูการจัดส่ง" })).toHaveAttribute("href", "/officer/requisitions/7?tab=delivery");
    expect(screen.getByTestId("req-fulfillment")).toHaveTextContent("ให้จัดส่ง");
    expect(screen.getByTestId("export-requisition-pdf")).toBeInTheDocument();
  });

  it("shows the four delivery steps and information without editing actions", async () => {
    navState.params = { id: "7" };
    navState.search = new URLSearchParams("tab=delivery");
    const assigned = deliveryRequisition({ status: "ASSIGNED" }, {
      courier: { id: 4, name: "คุณสมศักดิ์ ส่งไว" },
      assignedAt: "2026-12-07T08:00:00+07:00",
    });
    mockFetch({ "GET /requisitions/7": { body: assigned }, "GET /materials": { body: materials } });
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });

    const timeline = await screen.findByTestId("timeline");
    const steps = within(timeline).getAllByRole("listitem");
    expect(steps).toHaveLength(4);
    for (const [index, label] of ["จัดเตรียมเสร็จสิ้น", "รอจัดส่ง", "กำลังจัดส่ง", "จัดส่งเสร็จสิ้น"].entries()) {
      expect(steps[index]).toHaveTextContent(label);
    }
    expect(screen.getByTestId("timeline-waiting-delivery")).toHaveAttribute("aria-current", "step");
    const details = screen.getByTestId("delivery-details");
    expect(details).toHaveTextContent("ห้องพักอาจารย์ SC2-310");
    expect(details).toHaveTextContent("ช่วงเช้า");
    expect(details).toHaveTextContent("วางไว้ ณ จุดที่ระบุ");
    expect(details).toHaveTextContent("วางที่โต๊ะหน้าห้องได้");
    expect(screen.getByTestId("delivery-courier")).toHaveTextContent("คุณสมศักดิ์ ส่งไว");
    expect(screen.getByRole("link", { name: "กลับไปแท็บการจัดส่ง" })).toHaveAttribute("href", "/officer/requisitions?tab=delivery");
    expect(screen.queryByRole("button", { name: "แก้ไขสถานที่ใช้งาน" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("export-requisition-pdf")).not.toBeInTheDocument();
    expect(screen.queryByTestId("prepare")).not.toBeInTheDocument();
  });
});

describe("officer detail: prepare confirmation", () => {
  it.each([
    ["PICKUP", "แจ้งผู้เบิกให้มารับของ"],
    ["DELIVERY", "ส่งงานเข้าคิวให้ผู้จัดส่งวัสดุ"],
  ] as const)("%s asks: %s", async (fulfillmentMethod, question) => {
    navState.params = { id: "7" };
    mockFetch({
      "GET /notifications": { body: { items: [], unreadCount: 0 } },
      "GET /requisitions/7": { body: fulfillmentMethod === "DELIVERY" ? deliveryRequisition({ status: "ACKNOWLEDGED" }) : withStatus("ACKNOWLEDGED") },
      "GET /materials": { body: materials },
    });
    renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("prepare"));
    expect(screen.getByRole("dialog")).toHaveTextContent(question);
  });
});

describe("requester detail: delivery tracking and evidence (UC-03)", () => {
  it("shows duration separately and refreshes a delayed ETA until delivery is complete", async ({ onTestFinished }) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => { vi.useRealTimers(); });
    vi.setSystemTime(new Date("2026-12-28T00:09:55+07:00"));
    navState.params = { id: "7" };
    const normal = {
      date: null,
      durationMinutes: 20,
      estimatedArrivalAt: "2026-12-28T00:13:00+07:00",
    };
    const initial = deliveryRequisition({ status: "PENDING" }, normal);
    const delayed = deliveryRequisition({ status: "PENDING" }, {
      ...normal, revisedArrivalAt: "2026-12-28T00:18:00+07:00",
    });
    const delivered = deliveryRequisition({ status: "DELIVERED" }, {
      ...normal, deliveredAt: "2026-12-28T00:10:50+07:00",
    });
    let response = initial;
    const { calls } = mockFetch({
      "GET /requisitions/7": () => ({ body: response }),
      "GET /materials": { body: materials },
    });
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });

    expect(await screen.findByTestId("delivery-when")).toHaveTextContent(/^20 นาที$/);
    expect(screen.getByText("เวลาที่คาดว่าจะถึง")).toBeVisible();
    const arrival = screen.getByTestId("delivery-arrival");
    expect(arrival).toHaveTextContent(/^00:13 น\.$/);

    response = delayed;
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    await waitFor(() => expect(arrival).toHaveTextContent(/00:18 น\.\s*ล่าช้า/));
    expect(screen.getByTestId("delivery-when")).toHaveTextContent(/^20 นาที$/);

    response = delivered;
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(await screen.findByTestId("delivery-delivered-at")).toHaveTextContent("00:10 น.");
    expect(screen.queryByTestId("delivery-arrival")).not.toBeInTheDocument();

    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(calls.filter((call) => call.path === "/requisitions/7")).toHaveLength(3);
  });

  it.each([
    ["PENDING", "preparation", "submitted", null],
    ["ACKNOWLEDGED", "preparation", "ack", null],
    ["PREPARED", "delivery", "prepared", "waiting-delivery"],
    ["ASSIGNED", "delivery", "prepared", "waiting-delivery"],
    ["OUT_FOR_DELIVERY", "delivery", "prepared", "out"],
    ["CANCELLED", null, null, null],
  ] as const)("%s marks the current stage in each delivery tab", async (status, overview, preparation, delivery) => {
    navState.params = { id: "7" };
    mockFetch({
      "GET /requisitions/7": { body: deliveryRequisition({ status }) },
      "GET /materials": { body: materials },
    });
    const user = userEvent.setup();
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });

    const list = await screen.findByRole("tablist", { name: "ติดตามสถานะ" });
    const mobileBack = within(list.closest<HTMLElement>('[data-slot="card"]')!).getByRole("link", { name: "กลับไปใบเบิกวัสดุของฉัน" });
    expect(mobileBack.parentElement).toHaveClass("md:hidden");
    expect(list.compareDocumentPosition(mobileBack) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const currentStep = (tab: string, key: string | null) => {
      const panel = screen.getByRole("tabpanel", { name: tab });
      expect(panel).toHaveAttribute("data-state", "active");
      const timeline = within(panel).getByTestId("timeline");
      expect(within(timeline).getAllByRole("listitem")).toHaveLength(3);
      expect(timeline.querySelector('[aria-current="step"]')?.getAttribute("data-testid") ?? null)
        .toBe(key ? `timeline-${key}` : null);
      const cancel = within(timeline).queryByRole("button", { name: "ยกเลิก" });
      if (status === "PENDING" && key) {
        expect(within(timeline).getByTestId(`timeline-${key}`)).toContainElement(cancel);
        expect(cancel).toBeVisible();
      } else {
        expect(cancel).toBeNull();
      }
    };

    expect(within(list).getByRole("tab", { name: "ภาพรวม" })).toHaveAttribute("aria-selected", "true");
    currentStep("ภาพรวม", overview);
    await user.click(within(list).getByRole("tab", { name: "จัดเตรียมวัสดุ" }));
    currentStep("จัดเตรียมวัสดุ", preparation);
    await user.click(within(list).getByRole("tab", { name: "จัดส่ง" }));
    currentStep("จัดส่ง", delivery);
    if (status === "CANCELLED") expect(screen.getByTestId("timeline-cancelled")).toHaveTextContent("ยกเลิกใบเบิกวัสดุ");
  });

  it("shows the courier, the handover method, the courier note and the evidence photo", async () => {
    navState.params = { id: "7" };
    URL.createObjectURL ??= () => "blob:photo";
    URL.revokeObjectURL ??= () => undefined;
    const delivered = deliveryRequisition({ status: "DELIVERED" }, {
      courier: { id: 4, name: "คุณสมศักดิ์ ส่งไว" },
      assignedAt: "2026-12-07T08:00:00+07:00",
      outForDeliveryAt: "2026-12-08T09:00:00+07:00",
      deliveredAt: "2026-12-08T09:30:00+07:00",
      resultNote: "วางไว้ใต้โต๊ะ",
      photos: [{ id: 1, url: "/requisitions/7/delivery-photos/1" }],
    });
    const { calls } = mockFetch({
      "GET /notifications": { body: { items: [], unreadCount: 0 } },
      "GET /requisitions/7": { body: delivered },
      "GET /materials": { body: materials },
      "GET /requisitions/7/delivery-photos/1": { body: "x" },
    });
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    const overview = await screen.findByRole("tabpanel", { name: "ภาพรวม" });
    const timeline = within(overview).getByTestId("timeline");
    expect(within(timeline).getByTestId("timeline-complete")).toHaveAttribute("aria-current", "step");
    expect(screen.queryByRole("heading", { name: "ติดตามสถานะ" })).not.toBeInTheDocument();
    const table = screen.getByTestId("items-table");
    const info = screen.getByRole("region", { name: "ข้อมูลใบเบิกวัสดุ" });
    expect(timeline.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(table.compareDocumentPosition(info) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(screen.getByRole("tab", { name: "จัดส่ง" }));
    expect(screen.getByTestId("timeline-out")).toHaveTextContent("กำลังจัดส่ง");
    const deliveryStep = screen.getByTestId("timeline-delivered");
    expect(deliveryStep).toHaveTextContent("จัดส่งเสร็จสิ้น");
    expect(within(deliveryStep).getByText("8 ธ.ค. 2569 09:30 น.")).toBeVisible();
    expect(deliveryStep).not.toHaveTextContent("คุณสมศักดิ์ ส่งไว");
    expect(deliveryStep).toHaveAttribute("aria-current", "step");
    expect(screen.getByTestId("delivery-courier")).toHaveTextContent("คุณสมศักดิ์ ส่งไว");
    expect(screen.getByTestId("delivery-handover-method")).toHaveTextContent("วางไว้ ณ จุดที่ระบุ");
    expect(screen.getByTestId("delivery-result-note")).toHaveTextContent("วางไว้ใต้โต๊ะ");
    await waitFor(() => expect(screen.getAllByTestId("delivery-photo")).toHaveLength(1));
    // loaded through the API client (token-protected), not as a plain <img src>
    expect(calls.filter((c) => c.path.includes("/delivery-photos/")).map((c) => c.path)).toEqual(["/requisitions/7/delivery-photos/1"]);
    expect(screen.queryByTestId("cancel-requisition")).toBeNull();
  });
});
