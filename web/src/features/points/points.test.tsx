import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PickupPointsResult, PointSummary, PointTransaction, Redemption, Reward } from "@/api/types";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { MyRequisitionDetailScreen } from "@/features/requisitions/MyRequisitionDetailScreen";
import { officer, requester, requisition } from "@/test/fixtures";
import { navState, router } from "@/test/navigation-mock";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { OfficerRewardsScreen } from "./OfficerRewardsScreen";
import { PointsScreen } from "./PointsScreen";

const AT = "2026-12-28T10:00:00+07:00";
const summary = (over: Partial<PointSummary> = {}): PointSummary => ({
  balance: 35,
  pickup: { points: 10, dailyCap: 1, monthlyCap: 4, earnedToday: 0, earnedThisMonth: 2 },
  reviewPoints: 5,
  courierReview: { points: 5, monthlyCap: 4, earnedThisMonth: 1 },
  ...over,
});
const reward = (over: Partial<Reward> = {}): Reward => ({ id: 1, name: "สมุดโน้ต", description: null, pointCost: 20, stock: 3, isActive: true, ...over });
const redemption = (over: Partial<Redemption> = {}): Redemption => ({
  id: 9, requester: { id: 1, name: "อ.สมชาย" }, rewardId: 1, rewardName: "สมุดโน้ต", pointsSpent: 20, status: "PENDING",
  createdAt: AT, handedOverAt: null, handedOverBy: null, cancelledAt: null, cancelledBy: null, ...over,
});
const page = <T,>(...items: T[]) => ({ body: { items, total: items.length, page: 1, pageSize: 10 } });

describe("requester points page", () => {
  it("shows balance, rules and which rewards can be redeemed", async () => {
    mockFetch({
      "GET /points/me": { body: summary({ pickup: { ...summary().pickup, earnedToday: 1 } }) },
      "GET /rewards": { body: [reward(), reward({ id: 2, name: "ร่ม", pointCost: 80 }), reward({ id: 3, name: "แก้ว", stock: 0 })] },
    });
    renderWithProviders(<PointsScreen />, { user: requester });
    expect(await screen.findByTestId("points-balance")).toHaveTextContent("35 แต้ม");
    expect(screen.getByTestId("pickup-progress")).toHaveTextContent("เดือนนี้ได้แล้ว 2 จาก 4 ครั้ง");
    expect(screen.getByTestId("pickup-progress")).toHaveTextContent("วันนี้ได้แต้มครบแล้ว");
    const [ok, dear, soldOut] = await screen.findAllByTestId("reward-card");
    expect(within(ok).getByTestId("reward-redeem")).toBeEnabled();
    expect(within(dear).getByTestId("reward-redeem")).toBeDisabled();
    expect(dear).toHaveTextContent("ขาดอีก 45 แต้ม");
    expect(within(soldOut).getByTestId("reward-redeem")).toBeDisabled();
    expect(soldOut).toHaveTextContent("หมด");
  });

  it("redeems after a question, with the price that was shown", async () => {
    let balance = 35;
    const { calls } = mockFetch({
      "GET /points/me": () => ({ body: summary({ balance }) }),
      "GET /rewards": { body: [reward()] },
      "POST /rewards/1/redeem": () => { balance = 15; return { status: 201, body: redemption() }; },
    });
    renderWithProviders(<PointsScreen />, { user: requester });
    await userEvent.click(await screen.findByTestId("reward-redeem"));
    expect(screen.getByTestId("confirm-modal")).toHaveTextContent("หลังแลกจะเหลือ 15 แต้ม");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(screen.getByTestId("points-balance")).toHaveTextContent("15 แต้ม"));
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ pointCost: 20 });
    expect(screen.queryByTestId("confirm-modal")).toBeNull();
  });

  it("a refusal shows the reason and reloads the rewards", async () => {
    let stock = 1;
    mockFetch({
      "GET /points/me": { body: summary() },
      "GET /rewards": () => ({ body: [reward({ stock })] }),
      "POST /rewards/1/redeem": () => { stock = 0; return { status: 409, body: { error: { code: "INVALID_STATUS_TRANSITION", message: "ของขวัญนี้หมดแล้ว" } } }; },
    });
    renderWithProviders(<PointsScreen />, { user: requester });
    await userEvent.click(await screen.findByTestId("reward-redeem"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByText("ของขวัญนี้หมดแล้ว")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("reward-redeem")).toBeDisabled());
  });

  it("only a waiting redemption can be cancelled", async () => {
    navState.search = new URLSearchParams("tab=redemptions");
    const { calls } = mockFetch({
      "GET /points/me": { body: summary() },
      "GET /redemptions/mine": page(redemption(), redemption({ id: 8, status: "HANDED_OVER", handedOverAt: AT })),
      "POST /redemptions/9/cancel": { body: redemption({ status: "CANCELLED" }) },
    });
    renderWithProviders(<PointsScreen />, { user: requester });
    const rows = await screen.findAllByTestId("redemption-row");
    expect(within(rows[1]).queryByTestId("redemption-cancel")).toBeNull();
    await userEvent.click(within(rows[0]).getByTestId("redemption-cancel"));
    expect(screen.getByTestId("confirm-modal")).toHaveTextContent("คืน 20 แต้ม");
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(calls.some((c) => c.path === "/redemptions/9/cancel")).toBe(true));
  });

  it("history names each event and signs the amount", async () => {
    navState.search = new URLSearchParams("tab=history");
    const row = (over: Partial<PointTransaction>): PointTransaction => ({ id: 1, type: "PICKUP", amount: 10, requisition: null, materialName: null, rewardName: null, createdAt: AT, ...over });
    mockFetch({
      "GET /points/me": { body: summary() },
      "GET /points/me/transactions": page(
        row({ id: 4, type: "REDEMPTION_REFUND", amount: 20, rewardName: "ร่ม" }),
        row({ id: 3, type: "REDEMPTION", amount: -20, rewardName: "ร่ม" }),
        row({ id: 2, type: "SUPPLY_REVIEW", amount: 5, materialName: "ถ่าน AA" }),
        row({ requisition: { id: 7, number: "REQ-202612-0007" } }),
      ),
    });
    renderWithProviders(<PointsScreen />, { user: requester });
    const rows = await screen.findAllByTestId("points-row");
    expect(rows.map((r) => r.lastChild?.textContent)).toEqual(["+20", "−20", "+5", "+10"]);
    expect(rows[2]).toHaveTextContent("รีวิววัสดุ ถ่าน AA");
    expect(within(rows[3]).getByRole("link")).toHaveAttribute("href", "/requisitions/7");
  });
});

describe("pickup result on the requisition", () => {
  it.each([
    ["AWARDED", "ได้แต้มจากการมารับวัสดุเองแล้ว"],
    ["DAILY_CAP", "วันนี้ได้แต้มมารับเองครบแล้ว"],
    ["MONTHLY_CAP", "เดือนนี้ได้แต้มมารับเองครบแล้ว"],
    ["NOTHING_ISSUED", "ไม่มีวัสดุที่จ่ายจริง"],
    ["BEFORE_START", "สร้างก่อนเริ่มใช้ระบบแต้ม"],
  ] as [PickupPointsResult, string][])("%s", async (pointsResult, text) => {
    navState.params = { id: "7" };
    mockFetch({
      "GET /requisitions/7": { body: requisition({ status: "RECEIVED", receipt: { officerConfirmedAt: AT, officerConfirmedBy: null, requesterConfirmedAt: AT, receivedAt: AT, pointsResult } }) },
      "GET /supply-reviews/mine": { body: [] },
    });
    renderWithProviders(<MyRequisitionDetailScreen />, { user: requester });
    expect(await screen.findByTestId("pickup-points")).toHaveTextContent(text);
  });
});

describe("officer rewards page", () => {
  it("hands over a waiting redemption after a question", async () => {
    let waiting = [redemption()];
    const { calls } = mockFetch({
      "GET /redemptions": () => page(...waiting),
      "POST /redemptions/9/hand-over": () => { waiting = []; return { body: redemption({ status: "HANDED_OVER" }) }; },
    });
    renderWithProviders(<OfficerRewardsScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("redemption-hand-over"));
    expect(screen.getByTestId("confirm-modal")).toHaveTextContent("มอบ สมุดโน้ต ให้ อ.สมชาย แล้วใช่หรือไม่");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("redemptions-empty")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "GET" && c.search.includes("pageSize=20"))?.search).toContain("status=PENDING");
  });

  it("adds a reward; wrong numbers stop at the form", async () => {
    const { calls } = mockFetch({
      "GET /redemptions": page(),
      "GET /rewards": { body: [] },
      "POST /rewards": { status: 201, body: reward() },
    });
    renderWithProviders(<OfficerRewardsScreen />, { user: officer });
    await userEvent.click(screen.getByTestId("tab-manage"));
    await userEvent.click(await screen.findByTestId("reward-add"));
    await userEvent.type(screen.getByLabelText(/ชื่อของขวัญ/), " ร่ม ");
    await userEvent.type(screen.getByLabelText(/แต้มที่ใช้แลก/), "0");
    await userEvent.type(screen.getByLabelText(/จำนวนที่แลกได้/), "4");
    await userEvent.click(screen.getByTestId("reward-save"));
    expect(await screen.findByText("กรุณากรอกจำนวนเต็มตั้งแต่ 1 ถึง 1,000,000")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    await userEvent.type(screen.getByLabelText(/แต้มที่ใช้แลก/), "{Backspace}80");
    await userEvent.click(screen.getByTestId("reward-save"));
    await waitFor(() => expect(screen.queryByTestId("reward-modal")).toBeNull());
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ name: "ร่ม", description: null, pointCost: 80, stock: 4 });
  });

  // the other side changed stock 3 -> 2 and price 20 -> 60 while the form was open
  it.each([
    ["untouched fields take the current values", {}, { description: "ปกแข็ง", pointCost: 60, stock: 2 }],
    ["a number the officer typed is kept", { stock: "10" }, { description: "ปกแข็ง", pointCost: 60, stock: 10 }],
  ])("a reward changed while the form is open is refused once: %s", async (_name, typed: { stock?: string }, saved) => {
    let current = reward({ stock: 3 });
    const { calls } = mockFetch({
      "GET /redemptions": page(),
      "GET /rewards": () => ({ body: [current] }),
      "PUT /rewards/1": ({ body }) => (body as { previous: { stock: number } }).previous.stock === current.stock
        ? { body: reward() }
        : { status: 409, body: { error: { code: "INVALID_STATUS_TRANSITION", message: "จำนวนของขวัญเปลี่ยนเป็น 2 ชิ้น" } } },
    });
    renderWithProviders(<OfficerRewardsScreen />, { user: officer });
    await userEvent.click(screen.getByTestId("tab-manage"));
    await userEvent.click(await screen.findByTestId("reward-edit"));
    await userEvent.type(screen.getByLabelText(/รายละเอียด/), "ปกแข็ง");
    if (typed.stock) {
      await userEvent.clear(screen.getByLabelText(/จำนวนที่แลกได้/));
      await userEvent.type(screen.getByLabelText(/จำนวนที่แลกได้/), typed.stock);
    }
    current = reward({ stock: 2, pointCost: 60 });
    await userEvent.click(screen.getByTestId("reward-save"));
    expect(await screen.findByTestId("reward-error")).toHaveTextContent("เปลี่ยนเป็น 2 ชิ้น");
    await userEvent.click(screen.getByTestId("reward-save"));
    await waitFor(() => expect(screen.queryByTestId("reward-modal")).toBeNull());
    expect(calls.filter((c) => c.method === "PUT").at(-1)?.body).toEqual({
      name: "สมุดโน้ต", isActive: true, ...saved,
      previous: { name: "สมุดโน้ต", description: null, pointCost: 60, stock: 2, isActive: true },
    });
  });

  it("closes a reward without changing anything else", async () => {
    const { calls } = mockFetch({
      "GET /redemptions": page(),
      "GET /rewards": { body: [reward()] },
      "PUT /rewards/1": { body: reward({ isActive: false }) },
    });
    renderWithProviders(<OfficerRewardsScreen />, { user: officer });
    await userEvent.click(screen.getByTestId("tab-manage"));
    await userEvent.click(await screen.findByTestId("reward-toggle"));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT")?.body).toEqual({
      name: "สมุดโน้ต", description: null, pointCost: 20, stock: 3, isActive: false,
      previous: { name: "สมุดโน้ต", description: null, pointCost: 20, stock: 3, isActive: true },
    }));
  });
});

it.each([
  ["PICKUP_POINTS", "REQUISITION", "/requisitions/7"],
  ["NEW_REDEMPTION", "REDEMPTION", "/officer/rewards"],
  ["REDEMPTION_HANDED_OVER", "REDEMPTION", "/points?tab=redemptions"],
  ["REDEMPTION_CANCELLED", "REDEMPTION", "/points?tab=redemptions"],
])("bell: %s shows its whole message and opens %s %s", async (type, refType, href) => {
  mockFetch({ "GET /notifications": { body: { items: [{ id: 1, type, refType, refId: 7, message: "ข้อความเต็ม 10 แต้ม", isRead: true, createdAt: AT }], unreadCount: 0 } } });
  renderWithProviders(<NotificationBell />, { user: requester });
  await userEvent.click(screen.getByTestId("notification-bell"));
  const item = await screen.findByTestId("notification-item");
  expect(item).toHaveTextContent("ข้อความเต็ม 10 แต้ม");
  await userEvent.click(item);
  expect(router.push).toHaveBeenCalledWith(href);
});
