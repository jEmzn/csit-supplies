import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DashboardSummary } from "@/api/types";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { head } from "@/test/fixtures";
import { DashboardScreen } from "./DashboardScreen";

function summary(over: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    generatedAt: "2026-12-17T21:00:00+07:00",
    budget: {
      fiscalYear: 2027,
      amount: 30000,
      spent: 4593,
      remaining: 25407,
      funds: [
        { fundSource: "STATE_BUDGET", budget: 20000, spent: 1918, remaining: 18082 },
        { fundSource: "REVENUE", budget: 10000, spent: 2675, remaining: 7325 },
      ],
      unspecifiedSpent: 0,
      months: [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((month) => ({
        year: month >= 10 ? 2026 : 2027,
        month,
        issuedValue: month === 10 ? 1630 : month === 11 ? 2963 : 0,
      })),
    },
    leaders: {
      totalIssuedValue: 4593,
      requester: { name: "อ.สมหญิง รักเรียน", issuedValue: 2400, issuedQuantity: 26, requisitionCount: 2 },
      category: { name: "กระดาษ", issuedValue: 3600, issuedQuantity: 30, requisitionCount: 2 },
      location: { name: "SC2-305", issuedValue: 2310, issuedQuantity: 24, requisitionCount: 1 },
    },
    counts: { pendingRequisitions: 2, preparingRequisitions: 1, openPurchaseRequests: 3, lowStockMaterials: 2, outOfStockMaterials: 1 },
    lowStock: [
      { id: 3, code: "PP-001", name: "กระดาษ A4 80 แกรม", unit: "รีม", balance: 0, available: 0, reorderPoint: 5 },
      { id: 13, code: "IT-004", name: "ถ่าน AA", unit: "แพ็ก", balance: 4, available: 4, reorderPoint: 5 },
    ],
    pendingRequisitions: [
      { id: 6, number: "REQ-202612-0001", requesterName: "อ.สมชาย ใจดี", location: "SC2-201", itemCount: 2, requestedAt: "2026-12-02T09:15:00+07:00" },
    ],
    monthlyTrend: [
      { year: 2026, month: 11, requisitionCount: 3, issuedQuantity: 12 },
      { year: 2026, month: 12, requisitionCount: 0, issuedQuantity: 0 },
    ],
    topMaterialsThisMonth: [],
    ...over,
  };
}

describe("DashboardScreen (S-11, department head)", () => {
  it("shows the work counts, low stock and pending requisitions read-only", async () => {
    mockFetch({ "GET /dashboard": { body: summary() } });
    renderWithProviders(<DashboardScreen />, { user: head });

    expect(await screen.findByTestId("stat-pending-value")).toHaveTextContent("2");
    expect(screen.getByTestId("stat-purchases-value")).toHaveTextContent("3");
    expect(screen.getByTestId("stat-low-stock")).toHaveTextContent("หมดแล้ว 1 รายการ");

    const lowRows = screen.getAllByTestId("low-stock-row");
    expect(lowRows.map((r) => r.dataset.code)).toEqual(["PP-001", "IT-004"]);
    expect(within(lowRows[0]).getByText("หมด")).toBeInTheDocument();
    expect(within(lowRows[1]).getByText("4 แพ็ก")).toBeInTheDocument();

    const pending = screen.getByTestId("pending-row");
    expect(pending).toHaveTextContent("REQ-202612-0001");
    expect(pending).toHaveTextContent("อ.สมชาย ใจดี · SC2-201 · 2 รายการ");

    expect(screen.getAllByTestId("trend-row")[0]).toHaveAccessibleName("พ.ย. 69: จ่าย 3 ใบ รวม 12 ชิ้น");
    expect(screen.getByTestId("top-empty")).toHaveTextContent("เดือนนี้ยังไม่มีการจ่ายวัสดุ");
    // the head only reads: no links into the officer's work pages (only the head's own breakdown); the only action is the budget
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/head/breakdown"]);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["แก้งบประมาณ"]);
  });

  it("shows empty states when nothing needs attention", async () => {
    mockFetch({
      "GET /dashboard": {
        body: summary({
          counts: { pendingRequisitions: 0, preparingRequisitions: 0, openPurchaseRequests: 0, lowStockMaterials: 0, outOfStockMaterials: 0 },
          lowStock: [],
          pendingRequisitions: [],
        }),
      },
    });
    renderWithProviders(<DashboardScreen />, { user: head });
    expect(await screen.findByTestId("low-stock-empty")).toHaveTextContent("ยังไม่มีวัสดุใกล้หมด");
    expect(screen.getByTestId("pending-empty")).toHaveTextContent("ไม่มีใบเบิกที่รอรับทราบ");
    expect(screen.queryByText("หมดแล้ว", { exact: false })).toBeNull();
  });

  it("compares this fiscal year's spending with each fund's budget, and the two funds with each other", async () => {
    mockFetch({ "GET /dashboard": { body: summary() } });
    renderWithProviders(<DashboardScreen />, { user: head });
    expect(await screen.findByText("มูลค่าการเบิกเทียบงบประมาณ ปีงบประมาณ 2570")).toBeInTheDocument();
    const state = within(screen.getByTestId("fund-STATE_BUDGET"));
    expect(state.getByText("งบประมาณแผ่นดิน")).toBeInTheDocument();
    expect(state.getByTestId("fund-budget")).toHaveTextContent("20,000.00");
    expect(state.getByTestId("fund-spent")).toHaveTextContent("1,918.00");
    expect(state.getByTestId("fund-remaining")).toHaveTextContent("18,082.00");
    expect(state.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "10");
    expect(within(screen.getByTestId("fund-REVENUE")).getByTestId("fund-spent")).toHaveTextContent("2,675.00");
    expect(screen.getByTestId("fund-difference")).toHaveTextContent("ใช้เงินรายได้มากกว่าอีกแหล่ง 757.00 บาท");
    expect(within(screen.getByTestId("budget-months")).getByLabelText("พ.ย.: 2,963.00 บาท")).toBeInTheDocument();
  });

  it("shows who, which material category and which room drew the most this fiscal year", async () => {
    mockFetch({ "GET /dashboard": { body: summary() } });
    renderWithProviders(<DashboardScreen />, { user: head });
    expect(await screen.findByTestId("leader-requester")).toHaveTextContent("อ.สมหญิง รักเรียน");
    expect(screen.getByTestId("leader-requester")).toHaveTextContent("52% ของมูลค่าทั้งหมด");
    expect(screen.getByTestId("leader-category")).toHaveTextContent("กระดาษ");
    expect(screen.getByTestId("leader-location")).toHaveTextContent("SC2-305");
    expect(screen.getByTestId("leaders-more")).toHaveAttribute("href", "/head/breakdown");
  });

  it("sets the budget when none exists yet", async () => {
    const base = summary().budget;
    const noBudget = summary({
      budget: { ...base, amount: null, remaining: null, funds: base.funds.map((f) => ({ ...f, budget: null, remaining: null })) },
    });
    const { calls } = mockFetch({
      "GET /dashboard": { body: noBudget },
      "PUT /dashboard/budget/2027": { body: { fiscalYear: 2027, stateBudget: 45000.25, revenue: null } },
    });
    renderWithProviders(<DashboardScreen />, { user: head });
    expect(await screen.findAllByTestId("fund-missing")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "ตั้งงบประมาณ" }));
    const dialog = within(await screen.findByRole("dialog", { name: "งบประมาณค่าวัสดุ ปีงบประมาณ 2570" }));
    const amount = dialog.getByRole("textbox", { name: "งบประมาณแผ่นดิน (บาท)" });
    await userEvent.type(amount, "฿45,000.๒g5");
    expect(amount).toHaveValue("45000.25");
    // revenue left blank = amount not known yet
    await userEvent.click(dialog.getByRole("button", { name: "บันทึกงบประมาณ" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ stateBudget: 45000.25, revenue: null });
  });
});
