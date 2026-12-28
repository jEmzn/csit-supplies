import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReceiptInfo, Requisition, SupplyReview } from "@/api/types";
import { MyRequisitionDetailScreen } from "@/features/requisitions/MyRequisitionDetailScreen";
import { OfficerRequisitionDetailScreen } from "@/features/requisitions/OfficerRequisitionDetailScreen";
import { OfficerRequisitionsScreen } from "@/features/requisitions/OfficerRequisitionsScreen";
import { OfficerPurchaseRequestDetailScreen } from "@/features/purchase/OfficerPurchaseRequestDetailScreen";
import { StockScreen } from "@/features/stock/StockScreen";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { deliveryRequisition, material, officer, purchaseRequest, requester, requisition } from "@/test/fixtures";
import { navState } from "@/test/navigation-mock";

const AT = "2026-12-28T10:00:00+07:00";
const noReceipt: ReceiptInfo = { officerConfirmedAt: null, officerConfirmedBy: null, requesterConfirmedAt: null, receivedAt: null, pointsResult: null };
const byOfficer: ReceiptInfo = { ...noReceipt, officerConfirmedAt: AT, officerConfirmedBy: { id: 3, name: "คุณมานี มีของ" } };
const byRequester: ReceiptInfo = { ...noReceipt, requesterConfirmedAt: AT };

const pickup = (receipt: ReceiptInfo = noReceipt, over: Partial<Requisition> = {}) => requisition({
  status: "PREPARED",
  acknowledgedAt: AT,
  preparedAt: AT,
  receipt,
  items: requisition().items.map((i) => ({ ...i, issuedQty: i.requestedQty })),
  ...over,
});
const receivedReq = (over: Partial<Requisition> = {}) =>
  pickup({ ...byOfficer, requesterConfirmedAt: AT, receivedAt: AT }, { status: "RECEIVED", ...over });
const review = (over: Partial<SupplyReview> = {}): SupplyReview => ({ materialId: 1, rating: 4, comment: "เขียนลื่น", createdAt: AT, updatedAt: AT, ...over });
const materials = { body: { items: [material()], total: 1, page: 1, pageSize: 100 } };

describe("receipt confirmation (pickup)", () => {
  it.each([
    ["requester", MyRequisitionDetailScreen, requester, byRequester, "รอเจ้าหน้าที่ยืนยันการรับ"],
    ["officer", OfficerRequisitionDetailScreen, officer, byOfficer, "รอผู้เบิกยืนยันการรับ"],
  ] as const)("%s confirms after a question, then waits for the other side", async (_who, Screen, user, after, waiting) => {
    navState.params = { id: "7" };
    let current = pickup();
    const { calls } = mockFetch({
      "GET /requisitions/7": () => ({ body: current }),
      "GET /materials": materials,
      "POST /requisitions/7/confirm-receipt": () => {
        current = pickup(after);
        return { body: current };
      },
    });
    renderWithProviders(<Screen />, { user });
    await userEvent.click(await screen.findByTestId("confirm-receipt"));
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    expect(screen.getByTestId("confirm-modal")).toHaveTextContent("ย้อนกลับไม่ได้");
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(screen.getByTestId("timeline-received")).toHaveTextContent(waiting));
    expect(screen.queryByTestId("confirm-receipt")).toBeNull();
  });

  it("the other side still has its own button; a finished pickup has none", async () => {
    navState.params = { id: "7" };
    let body = pickup(byOfficer);
    mockFetch({ "GET /requisitions/7": () => ({ body }), "GET /materials": materials, "GET /supply-reviews/mine": { body: [] } });
    const { client } = renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    expect(await screen.findByTestId("confirm-receipt")).toBeInTheDocument();
    body = receivedReq();
    await client.invalidateQueries();
    await waitFor(() => expect(screen.getByTestId("status-badge")).toHaveTextContent("รับวัสดุแล้ว"));
    expect(screen.queryByTestId("confirm-receipt")).toBeNull();
    expect(screen.getByTestId("timeline-received")).toHaveAttribute("data-tone", "done");
  });

  it("a 409 (the other tab was faster) shows the reason", async () => {
    navState.params = { id: "7" };
    mockFetch({
      "GET /requisitions/7": { body: pickup() },
      "GET /materials": materials,
      "POST /requisitions/7/confirm-receipt": { status: 409, body: { error: { code: "INVALID_STATUS_TRANSITION", message: "คุณยืนยันไปแล้ว" } } },
    });
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    await userEvent.click(await screen.findByTestId("confirm-receipt"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("cancel-notice")).toHaveTextContent("คุณยืนยันไปแล้ว");
  });

  it("a delivery has neither the button nor the pickup step", async () => {
    navState.params = { id: "7" };
    mockFetch({ "GET /requisitions/7": { body: deliveryRequisition({ receipt: null }) }, "GET /materials": materials });
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    await screen.findByTestId("timeline-delivered");
    expect(screen.queryByTestId("timeline-received")).toBeNull();
    expect(screen.queryByTestId("confirm-receipt")).toBeNull();
  });

  it("officer list: the filter exists only on the prepared tab and shows who is missing", async () => {
    const row = {
      id: 7, number: "REQ-202612-0002", requester: { id: 1, name: "อ.สมชาย ใจดี" }, type: "OFFICIAL", location: "", status: "PREPARED",
      requestedAt: AT, itemCount: 1, fulfillmentMethod: "PICKUP", officerConfirmedReceipt: false, requesterConfirmedReceipt: true,
    };
    const { calls } = mockFetch({ "GET /requisitions": { body: { items: [row], total: 1, page: 1, pageSize: 20 } } });
    renderWithProviders(<OfficerRequisitionsScreen />, { user: officer });
    await screen.findByTestId("requisition-row");
    expect(screen.queryByTestId("filter-awaiting-receipt")).toBeNull();
    await userEvent.click(screen.getByTestId("tab-PREPARED"));
    const filter = await screen.findByTestId("filter-awaiting-receipt");
    await userEvent.click(filter);
    expect(filter).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(calls.some((c) => c.search.includes("awaitingReceipt=true") && c.search.includes("status=PREPARED"))).toBe(true));
    expect(await screen.findByTestId("receipt-waiting")).toHaveTextContent("รอเจ้าหน้าที่ยืนยันการรับ");
    await userEvent.click(screen.getByTestId("tab-ALL"));
    await waitFor(() => expect(calls.at(-1)!.search).not.toContain("status="));
    expect(calls.at(-1)!.search).not.toContain("awaitingReceipt");
  });
});

describe("requester review", () => {
  it("no review column before the materials are received", async () => {
    navState.params = { id: "7" };
    const { calls } = mockFetch({ "GET /requisitions/7": { body: pickup() }, "GET /materials": materials });
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    await screen.findAllByTestId("item-row");
    expect(screen.queryByTestId("review-open")).toBeNull();
    expect(calls.some((c) => c.path.startsWith("/supply-reviews"))).toBe(false);
  });

  it("needs stars, sends the review once and then shows it", async () => {
    navState.params = { id: "7" };
    let mine: SupplyReview[] = [];
    const items = receivedReq().items.map((i, n) => (n === 1 ? { ...i, issuedQty: 0 } : i));
    const { calls } = mockFetch({
      "GET /requisitions/7": { body: receivedReq({ items }) },
      "GET /materials": materials,
      "GET /supply-reviews/mine": () => ({ body: mine }),
      "PUT /supply-reviews/materials/1/mine": () => {
        mine = [review()];
        return { body: mine[0] };
      },
    });
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    // issued 0: nothing to review
    expect(await screen.findAllByTestId("review-open")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "รีวิววัสดุ ปากกาไวท์บอร์ด สีน้ำเงิน" }));
    const dialog = within(await screen.findByTestId("review-modal"));
    expect(dialog.getByText(/เจ้าหน้าที่พัสดุจะเห็นชื่อ/)).toBeInTheDocument();
    await userEvent.click(dialog.getByTestId("review-save"));
    expect(dialog.getByTestId("star-error")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("radio", { name: "4 ดาว" }));
    await userEvent.type(dialog.getByLabelText("ความเห็นเพิ่มเติม"), " เขียนลื่น ");
    await userEvent.click(dialog.getByTestId("review-save"));
    await waitFor(() => expect(screen.queryByTestId("review-modal")).toBeNull());
    expect(calls.filter((c) => c.method === "PUT").map((c) => c.body)).toEqual([{ rating: 4, comment: "เขียนลื่น" }]);
    expect(screen.getByRole("img", { name: "4 จาก 5 ดาว" })).toBeInTheDocument();
    expect(screen.getByTestId("review-open")).toHaveTextContent("แก้ไข");
  });

  it("a delivered requisition opens the existing review for editing and keeps the form on error", async () => {
    navState.params = { id: "7" };
    mockFetch({
      "GET /requisitions/7": { body: deliveryRequisition({ status: "DELIVERED" }, { deliveredAt: AT }) },
      "GET /materials": materials,
      "GET /supply-reviews/mine": { body: [review()] },
      "PUT /supply-reviews/materials/1/mine": { status: 409, body: { error: { code: "INVALID_STATUS_TRANSITION", message: "รีวิวไม่ได้" } } },
    });
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    await userEvent.click(await screen.findByRole("button", { name: /แก้ไขรีวิว/ }));
    const dialog = within(await screen.findByTestId("review-modal"));
    expect(dialog.getByRole("radio", { name: "4 ดาว" })).toBeChecked();
    expect(dialog.getByTestId("review-comment")).toHaveValue("เขียนลื่น");
    await userEvent.click(dialog.getByTestId("review-save"));
    expect(await dialog.findByTestId("review-error")).toHaveTextContent("รีวิวไม่ได้");
  });
});

describe("officer ratings", () => {
  const ratings = {
    "GET /supply-reviews/summary": { body: [{ materialId: 1, averageRating: 4, reviewCount: 2 }] },
    "GET /supply-reviews/materials/1": {
      body: { items: [{ ...review(), reviewer: { id: 1, name: "อ.สมชาย ใจดี" } }, { ...review({ comment: null }), reviewer: { id: 2, name: "อ.สมหญิง รักเรียน" } }], total: 2, page: 1, pageSize: 10 },
    },
  };

  it("stock: average under the name opens the reviews with names", async () => {
    mockFetch({
      ...ratings,
      "GET /materials": { body: { items: [material(), material({ id: 2, code: "ST-002", name: "ปากกาแดง" })], total: 2, page: 1, pageSize: 100 } },
      "GET /categories": { body: [] },
    });
    renderWithProviders(<StockScreen />, { user: officer });
    const rating = await screen.findByTestId("supply-rating"); // only the reviewed material
    expect(rating).toHaveTextContent("4.0(2 รีวิว)");
    await userEvent.click(rating);
    const rows = await screen.findAllByTestId("review-row");
    expect(rows[0]).toHaveTextContent("อ.สมชาย ใจดี");
    expect(rows[0]).toHaveTextContent("เขียนลื่น");
    expect(rows[1]).toHaveTextContent("ไม่มีความเห็นเพิ่มเติม");
  });

  it("requisition: the requester's own stars and comment per material, only once received", async () => {
    navState.params = { id: "7" };
    const items = receivedReq().items.map((i, n) => (n === 1 ? { ...i, issuedQty: 0 } : i));
    let body = pickup(byOfficer);
    const { calls } = mockFetch({ "GET /requisitions/7": () => ({ body }), "GET /materials": materials, "GET /supply-reviews/requisitions/7": { body: [review()] } });
    const { client } = renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
    await screen.findAllByTestId("item-row");
    expect(screen.queryByTestId("requester-review")).toBeNull();
    expect(calls.some((c) => c.path.startsWith("/supply-reviews"))).toBe(false);
    body = receivedReq({ items });
    await client.invalidateQueries();
    await waitFor(() => expect(screen.getAllByTestId("requester-review")[0]).toHaveTextContent("เขียนลื่น"));
    const cells = screen.getAllByTestId("requester-review");
    expect(within(cells[0]).getByRole("img", { name: "4 จาก 5 ดาว" })).toBeInTheDocument();
    expect(cells[1]).not.toHaveTextContent("ยังไม่มีรีวิว"); // issued 0: nothing to review
  });

  it("purchase request: shows the average of a catalogue material", async () => {
    navState.params = { id: "2" };
    mockFetch({ ...ratings, "GET /purchase-requests/2": { body: purchaseRequest({ materialId: 1 }) }, "GET /materials": materials });
    renderWithProviders(<OfficerPurchaseRequestDetailScreen />, { user: officer });
    expect(await screen.findByTestId("supply-rating")).toHaveTextContent("4.0");
  });
});
