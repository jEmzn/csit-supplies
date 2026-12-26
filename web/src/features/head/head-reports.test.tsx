import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportBreakdown, RequesterBreakdown, YearlyReport } from "@/api/types";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { head } from "@/test/fixtures";
import { pickOption } from "@/test/controls";
import { currentFiscalYear } from "@/lib/fiscal-year";
import * as csv from "@/lib/csv";
import { BreakdownScreen } from "./BreakdownScreen";
import { YearlyReportScreen, yearlyReportCsv } from "./YearlyReportScreen";

const fy = currentFiscalYear();

const breakdown: ReportBreakdown = {
  fiscalYear: fy,
  month: null,
  byRequester: [
    { requesterId: 2, requesterName: "อ.สมหญิง รักเรียน", requisitionCount: 2, issuedQuantity: 26, issuedValue: 2400, stateBudgetValue: 0, revenueValue: 2400 },
    { requesterId: 1, requesterName: "อ.สมชาย ใจดี", requisitionCount: 3, issuedQuantity: 23, issuedValue: 2193, stateBudgetValue: 1918, revenueValue: 275 },
  ],
  byLocation: [{ location: "SC2-305", type: "ROOM_ACTIVITY", requisitionCount: 1, issuedQuantity: 24, issuedValue: 2310, stateBudgetValue: 0, revenueValue: 2310 }],
  byCategory: [{ categoryId: 2, categoryName: "กระดาษ", requisitionCount: 2, issuedQuantity: 30, issuedValue: 3600, stateBudgetValue: 1440, revenueValue: 2160 }],
  byFund: [
    { fundSource: "REVENUE", requisitionCount: 3, issuedQuantity: 31, issuedValue: 2675, stateBudgetValue: 0, revenueValue: 2675 },
    { fundSource: "STATE_BUDGET", requisitionCount: 2, issuedQuantity: 18, issuedValue: 1918, stateBudgetValue: 1918, revenueValue: 0 },
  ],
};

const requesterDetail: RequesterBreakdown = {
  fiscalYear: fy,
  month: null,
  requesterId: 2,
  requesterName: "อ.สมหญิง รักเรียน",
  requisitionCount: 2,
  issuedQuantity: 26,
  issuedValue: 2400,
  stateBudgetValue: 0,
  revenueValue: 2400,
  materials: [
    { materialId: 3, code: "PP-001", name: "กระดาษ A4 80 แกรม", unit: "รีม", unitPrice: 120, issuedQuantity: 18, issuedValue: 2160 },
    { materialId: 1, code: "ST-001", name: "ปากกาลูกลื่น สีน้ำเงิน", unit: "ด้าม", unitPrice: 25, issuedQuantity: 6, issuedValue: 150 },
  ],
  requisitions: [
    {
      id: 4,
      number: "REQ-2569-0004",
      issuedAt: `${fy - 1}-11-20T10:00:00+07:00`,
      location: "SC2-305",
      fundSource: "REVENUE",
      issuedValue: 2310,
      items: [{ code: "PP-001", name: "กระดาษ A4 80 แกรม", unit: "รีม", unitPrice: 120, issuedQuantity: 18, issuedValue: 2160 }],
    },
  ],
};

const yearly: YearlyReport = {
  fiscalYear: fy,
  budget: 30000,
  totalIssuedValue: 4593,
  remainingBudget: 25407,
  funds: [
    { fundSource: "STATE_BUDGET", budget: 20000, spent: 1918, remaining: 18082 },
    { fundSource: "REVENUE", budget: null, spent: 2675, remaining: null },
  ],
  unspecifiedFundValue: 0,
  months: [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((month) => ({
    year: month >= 10 ? fy - 1 : fy,
    month,
    requisitionCount: month === 11 ? 3 : 0,
    issuedQuantity: month === 11 ? 31 : 0,
    issuedValue: month === 11 ? 4593 : 0,
  })),
  summary: [
    { materialId: 3, materialCode: "PP-001", materialName: "กระดาษ A4 80 แกรม", unit: "รีม", carriedOver: 30, received: 0, issued: 30, closing: 0, unitPrice: 120, issuedValue: 3600 },
  ],
};

describe("BreakdownScreen (S-12)", () => {
  it("shows requesters and places with value and share, and reloads for a chosen month", async () => {
    const { calls } = mockFetch({ "GET /reports/breakdown": { body: breakdown } });
    renderWithProviders(<BreakdownScreen />, { user: head });
    const rows = await screen.findAllByTestId("breakdown-requesters-row");
    expect(rows[0]).toHaveTextContent("อ.สมหญิง รักเรียน");
    expect(rows[0]).toHaveTextContent("2,400.00");
    expect(rows[0]).toHaveTextContent("52%");
    expect(screen.getByTestId("breakdown-locations-row")).toHaveTextContent("SC2-305");
    expect(screen.getByTestId("breakdown-categories-row")).toHaveTextContent("กระดาษ");
    expect(screen.getByTestId("breakdown-fund-difference")).toHaveTextContent("ใช้เงินรายได้มากกว่าอีกแหล่ง 757.00 บาท");
    expect(screen.getByTestId("breakdown-fund-STATE_BUDGET")).toHaveTextContent("1,918.00 บาท");
    expect(calls[0].search).toBe(`?fiscalYear=${fy}`);

    await pickOption("fiscal-month-select", `พฤศจิกายน ${fy - 1 + 543}`);
    await waitFor(() => expect(calls.at(-1)?.search).toBe(`?fiscalYear=${fy}&month=11`));
  });

  it("downloads both tables as one CSV", async () => {
    mockFetch({ "GET /reports/breakdown": { body: breakdown } });
    const spy = vi.spyOn(csv, "downloadCsv").mockImplementation(() => {});
    renderWithProviders(<BreakdownScreen />, { user: head });
    await screen.findAllByTestId("breakdown-requesters-row");
    await userEvent.click(screen.getByTestId("breakdown-download"));
    const [filename, rows] = spy.mock.calls[0];
    expect(filename).toBe(`breakdown-${fy + 543}.csv`);
    expect(rows).toContainEqual(["อ.สมชาย ใจดี", 3, 23, "2193.00", "1918.00", "275.00"]);
    expect(rows).toContainEqual(["SC2-305", 1, 24, "2310.00", "0.00", "2310.00"]);
    expect(rows).toContainEqual(["กระดาษ", 2, 30, "3600.00", "1440.00", "2160.00"]);
    expect(rows).toContainEqual(["เงินรายได้", 3, 31, "2675.00"]);
  });
});

describe("Requester detail", () => {
  it("opens what the clicked requester was issued, per material and per requisition, for the same period", async () => {
    const { calls } = mockFetch({
      "GET /reports/breakdown": { body: breakdown },
      "GET /reports/breakdown/requesters/2": { body: requesterDetail },
    });
    renderWithProviders(<BreakdownScreen />, { user: head });
    const [first] = await screen.findAllByTestId("breakdown-requesters-open");
    await userEvent.click(first);
    const dialog = await screen.findByTestId("requester-detail");
    expect(dialog).toHaveTextContent("รายละเอียดการเบิกของ อ.สมหญิง รักเรียน");
    const materials = await within(dialog).findAllByTestId("requester-detail-material-row");
    expect(materials[0]).toHaveTextContent("กระดาษ A4 80 แกรม");
    expect(materials[0]).toHaveTextContent("18 รีม");
    expect(materials[0]).toHaveTextContent("120.00");
    expect(materials[0]).toHaveTextContent("2,160.00");
    expect(within(dialog).getByTestId("requester-detail-requisition")).toHaveTextContent("REQ-2569-0004");
    expect(within(dialog).getByTestId("requester-detail-totals")).toHaveTextContent("2,400.00");
    expect(within(dialog).getByTestId("requester-detail-revenue")).toHaveTextContent("2,400.00");
    expect(within(dialog).getByTestId("requester-detail-fund")).toHaveTextContent("เงินรายได้");
    expect(calls.at(-1)?.search).toBe(`?fiscalYear=${fy}`);
  });
});

describe("YearlyReportScreen (S-13)", () => {
  it("shows the budget, the 12 fiscal months and the per-material totals", async () => {
    mockFetch({ "GET /reports/yearly": { body: yearly } });
    renderWithProviders(<YearlyReportScreen />, { user: head });
    const months = await screen.findAllByTestId("yearly-month-row");
    expect(months).toHaveLength(12);
    expect(months[0]).toHaveTextContent(`ตุลาคม ${fy - 1 + 543}`);
    expect(months[11]).toHaveTextContent(`กันยายน ${fy + 543}`);
    expect(screen.getByTestId("yearly-total-value")).toHaveTextContent("4,593.00");
    expect(within(screen.getByTestId("yearly-totals")).getByText("25,407.00 บาท")).toBeInTheDocument();
    expect(screen.getByTestId("yearly-material-row")).toHaveTextContent("3,600.00");
  });

  it("builds the CSV with totals, months and materials", () => {
    const rows = yearlyReportCsv(yearly);
    expect(rows[0]).toEqual(["รายงานวัสดุรายปีงบประมาณ", `ปีงบประมาณ ${fy + 543}`]);
    expect(rows[1]).toEqual(["งบประมาณ", "30000.00", "เบิกไปแล้ว", "4593.00", "คงเหลือ", "25407.00"]);
    expect(rows).toContainEqual([`พฤศจิกายน ${fy - 1 + 543}`, 3, 31, "4593.00"]);
    expect(rows.at(-1)).toEqual(["PP-001", "กระดาษ A4 80 แกรม", "รีม", 30, 0, 30, 0, "120.00", "3600.00"]);
  });
});
