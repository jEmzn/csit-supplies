import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CourierReview, SavedCourierReview } from "@/api/types";
import { CourierHistoryScreen } from "@/features/deliveries/CourierDeliveriesScreen";
import { MyRequisitionDetailScreen } from "@/features/requisitions/MyRequisitionDetailScreen";
import { OfficerRequisitionDetailScreen } from "@/features/requisitions/OfficerRequisitionDetailScreen";
import { courier, deliveryRequisition, material, officer, requester } from "@/test/fixtures";
import { navState } from "@/test/navigation-mock";
import { mockFetch, renderWithProviders } from "@/test/utils";

const AT = "2026-12-28T10:00:00+07:00";
const COURIER = { id: 4, name: "คุณสมศักดิ์ ส่งไว" };
const review = (over: Partial<CourierReview> = {}): CourierReview => ({ rating: 4, comment: "ตรงเวลา", createdAt: AT, updatedAt: AT, ...over });
const materials = { body: { items: [material()], total: 1, page: 1, pageSize: 100 } };
const delivered = deliveryRequisition({ status: "DELIVERED" }, { courier: COURIER, deliveredAt: AT });

describe("requester reviews the courier", () => {
  const setup = (saved: Partial<SavedCourierReview>, existing: CourierReview | null = null) => {
    navState.params = { id: "7" };
    let current = existing;
    const mock = mockFetch({
      "GET /requisitions/7": { body: delivered },
      "GET /materials": materials,
      "GET /supply-reviews/mine": { body: [] },
      "GET /requisitions/7/courier-review": () => ({ body: { review: current } }),
      "PUT /requisitions/7/courier-review": () => {
        current = review();
        return { body: { ...current, isNew: true, pointsEarned: 0, ...saved } };
      },
    });
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    return mock;
  };

  it("needs stars, saves, tells the points and then offers editing", async () => {
    const { calls } = setup({ pointsEarned: 5 });
    await userEvent.click(await screen.findByTestId("courier-review-open"));
    const dialog = within(await screen.findByTestId("review-modal"));
    expect(dialog.getByText(COURIER.name)).toBeInTheDocument();
    expect(dialog.getByText(/ไม่เห็นชื่อคุณ/)).toBeInTheDocument();
    await userEvent.click(dialog.getByTestId("review-save"));
    expect(dialog.getByTestId("star-error")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("radio", { name: "4 ดาว" }));
    await userEvent.type(dialog.getByTestId("review-comment"), " ตรงเวลา ");
    await userEvent.click(dialog.getByTestId("review-save"));
    await waitFor(() => expect(screen.queryByTestId("review-modal")).toBeNull());
    expect(calls.filter((c) => c.method === "PUT").map((c) => c.body)).toEqual([{ rating: 4, comment: "ตรงเวลา" }]);
    expect(await screen.findByText(/ได้รับ 5 แต้ม/)).toBeInTheDocument();
    expect(screen.getByTestId("courier-review-open")).toHaveTextContent("แก้ไขรีวิวผู้จัดส่ง");
  });

  it.each([
    ["a new review over the monthly cap says why", { isNew: true }, null, /เดือนนี้ได้แต้มรีวิวผู้จัดส่งครบแล้ว/],
    ["an edit does not mention points", { isNew: false }, review(), /^บันทึกรีวิวผู้จัดส่งแล้ว$/],
  ] as const)("%s", async (_name, saved, existing, message) => {
    setup(saved, existing);
    await userEvent.click(await screen.findByTestId("courier-review-open"));
    await userEvent.click(screen.getByRole("radio", { name: "4 ดาว" }));
    await userEvent.click(screen.getByTestId("review-save"));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it("is not offered before the delivery is finished", async () => {
    navState.params = { id: "7" };
    const { calls } = mockFetch({ "GET /requisitions/7": { body: deliveryRequisition({ status: "OUT_FOR_DELIVERY" }, { courier: COURIER }) }, "GET /materials": materials });
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    await screen.findAllByTestId("item-row");
    expect(screen.queryByTestId("courier-review-open")).toBeNull();
    expect(calls.some((c) => c.path.includes("courier-review"))).toBe(false);
  });
});

it("officer: this delivery's review, and the courier's average opens all reviews with names", async () => {
  navState.params = { id: "7" };
  mockFetch({
    "GET /requisitions/7": { body: delivered },
    "GET /materials": materials,
    "GET /requisitions/7/courier-review": { body: { review: review() } },
    "GET /courier-reviews/summary": { body: [{ courierId: 4, averageRating: 3.5, reviewCount: 2 }] },
    "GET /courier-reviews/couriers/4": {
      body: { items: [{ ...review(), reviewer: { id: 1, name: "อ.สมชาย ใจดี" }, requisition: { id: 7, number: "REQ-202612-0007" } }], total: 1, page: 1, pageSize: 10 },
    },
  });
  renderWithProviders(<OfficerRequisitionDetailScreen />, { user: officer });
  await waitFor(() => expect(screen.getByTestId("delivery-review")).toHaveTextContent("ตรงเวลา"));
  await userEvent.click(await screen.findByTestId("courier-rating"));
  const row = await screen.findByTestId("review-row");
  expect(row).toHaveTextContent("อ.สมชาย ใจดี");
  expect(within(row).getByRole("link", { name: "REQ-202612-0007" })).toHaveAttribute("href", "/officer/requisitions/7");
});

describe("courier history", () => {
  const history = { body: { items: [], total: 0, page: 1, pageSize: 50 } };
  it("shows my average and the comments without names", async () => {
    mockFetch({
      "GET /deliveries": history,
      "GET /courier-reviews/received": { body: { averageRating: 4, items: [{ rating: 4, comment: "ตรงเวลา" }], total: 1, page: 1, pageSize: 10 } },
    });
    renderWithProviders(<CourierHistoryScreen />, { user: courier });
    const rating = await screen.findByTestId("courier-rating");
    expect(rating).toHaveTextContent("4.0(1 รีวิว)");
    await userEvent.click(rating);
    expect((await screen.findByTestId("review-row")).textContent).toBe("ตรงเวลา");
  });

  it("says so when there is no review yet", async () => {
    mockFetch({ "GET /deliveries": history, "GET /courier-reviews/received": { body: { averageRating: null, items: [], total: 0, page: 1, pageSize: 10 } } });
    renderWithProviders(<CourierHistoryScreen />, { user: courier });
    await waitFor(() => expect(screen.getByTestId("my-courier-rating")).toHaveTextContent("ยังไม่มีรีวิว"));
  });
});
