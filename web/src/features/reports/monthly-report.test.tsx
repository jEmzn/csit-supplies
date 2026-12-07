import { describe, expect, it } from "vitest";
import { pickOption } from "@/test/controls";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MonthlyReportView, NO_REQUISITIONS_MESSAGE } from "./MonthlyReportView";
import { MonthlyReportScreen } from "./MonthlyReportScreen";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { officer } from "@/test/fixtures";
import { router } from "@/test/navigation-mock";
import type { MonthlyReport } from "@/api/types";

const summary = [
  { materialId: 1, materialCode: "ST-001", materialName: "ปากกาไวท์บอร์ด สีน้ำเงิน", unit: "ด้าม", carriedOver: 36, received: 0, issued: 6, closing: 30 },
  { materialId: 3, materialCode: "PP-001", materialName: "กระดาษ A4 80 แกรม", unit: "รีม", carriedOver: 18, received: 0, issued: 18, closing: 0 },
];

const november: MonthlyReport = {
  year: 2026,
  month: 11,
  summary,
  requisitions: [
    {
      requisitionId: 4,
      number: "REQ-202611-0002",
      requester: { id: 2, name: "อ.สมหญิง รักเรียน" },
      location: "SC2-305",
      issuedAt: "2026-11-14T13:00:00+07:00",
      items: [{ materialName: "ปากกาไวท์บอร์ด สีน้ำเงิน", unit: "ด้าม", issuedQty: 6 }],
    },
  ],
};
const september: MonthlyReport = { year: 2026, month: 9, summary, requisitions: [] };

describe("MonthlyReportView (S-09)", () => {
  it("renders the summary table with carried over / received / issued / closing", () => {
    render(<MonthlyReportView report={november} mode="summary" />);
    const rows = screen.getAllByTestId("summary-row");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("ST-001");
    expect(rows[0].querySelector('[data-testid="carried-over"]')).toHaveTextContent("36");
    expect(rows[0].querySelector('[data-testid="issued"]')).toHaveTextContent("6");
    expect(rows[0].querySelector('[data-testid="closing"]')).toHaveTextContent("30");
    expect(screen.getByText("สรุปยอดวัสดุ พฤศจิกายน 2569")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "ยอดตั้งต้น" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "ยอดคงเหลือ" })).toBeInTheDocument();
  });

  it("opens the officer detail from a requisition row, including cells outside the link", async () => {
    render(<MonthlyReportView report={november} mode="requisitions" />);
    const row = screen.getByTestId("report-requisition-row");
    expect(row).toHaveTextContent("14 พ.ย. 2569");
    expect(row).toHaveTextContent("อ.สมหญิง รักเรียน");
    expect(row).toHaveTextContent("SC2-305");
    expect(screen.getByTestId("report-requisition-link")).toHaveAttribute("href", "/officer/requisitions/4");
    expect(screen.queryByTestId("report-empty")).toBeNull();
    await userEvent.click(within(row).getByText("SC2-305"));
    expect(router.push).toHaveBeenCalledWith("/officer/requisitions/4");
  });

  it("shows an empty state in the requisitions view", () => {
    render(<MonthlyReportView report={september} mode="requisitions" />);
    expect(screen.getByTestId("report-empty")).toHaveTextContent("ไม่พบรายการเบิกในเดือนที่เลือก");
    expect(NO_REQUISITIONS_MESSAGE).toBe("ไม่พบรายการเบิกในเดือนที่เลือก");
    expect(screen.queryByTestId("report-summary")).toBeNull();
    expect(screen.queryByTestId("report-requisitions")).toBeNull();
  });
});

describe("MonthlyReportScreen", () => {
  it("loads the current month by default and sends year/month as Gregorian numbers", async () => {
    const { calls } = mockFetch({ "GET /reports/monthly": { body: september } });
    renderWithProviders(<MonthlyReportScreen />, { user: officer });
    await screen.findByTestId("report-summary");
    expect(screen.queryByTestId("report-requisitions")).toBeNull();
    const search = new URLSearchParams(calls[0].search);
    expect(Number(search.get("year"))).toBeGreaterThan(2000);
    expect(Number(search.get("year"))).toBeLessThan(2400); // CE, not BE
    expect(Number(search.get("month"))).toBeGreaterThanOrEqual(1);
  });

  it("changing the month reloads without a page refresh; year dropdown shows B.E.", async () => {
    const { calls } = mockFetch({
      "GET /reports/monthly": ({ url }) => ({ body: url.searchParams.get("month") === "11" ? { ...november, year: Number(url.searchParams.get("year")) } : september }),
    });
    renderWithProviders(<MonthlyReportScreen />, { user: officer });
    await screen.findByTestId("report-summary");
    await userEvent.click(screen.getByTestId("year-select"));
    const yearOptions = (await screen.findAllByRole("option")).map((o) => Number(o.textContent));
    expect(yearOptions.every((y) => y > 2500)).toBe(true);
    await userEvent.keyboard("{Escape}");

    await pickOption("month-select", "พฤศจิกายน");
    await userEvent.click(screen.getByRole("tab", { name: "รายการเบิก" }));
    await waitFor(() => expect(screen.getByTestId("report-requisition-row")).toBeInTheDocument());
    expect(screen.queryByTestId("report-summary")).toBeNull();
    expect(calls.at(-1)?.search).toContain("month=11");

    await pickOption("month-select", "กันยายน");
    expect(await screen.findByTestId("report-empty")).toHaveTextContent("ไม่พบรายการเบิกในเดือนที่เลือก");
    await userEvent.click(screen.getByRole("tab", { name: "สรุปยอด" }));
    expect(screen.getByTestId("report-summary")).toBeInTheDocument();
  });

  it("prev / next buttons move by one month", async () => {
    const { calls } = mockFetch({ "GET /reports/monthly": { body: september } });
    renderWithProviders(<MonthlyReportScreen />, { user: officer });
    await screen.findByTestId("report-summary");
    const start = new URLSearchParams(calls[0].search);
    await userEvent.click(screen.getByTestId("month-next"));
    await waitFor(() => expect(calls.length).toBe(2));
    const next = new URLSearchParams(calls[1].search);
    const idx = (p: URLSearchParams) => Number(p.get("year")) * 12 + Number(p.get("month"));
    expect(idx(next) - idx(start)).toBe(1);
    await userEvent.click(screen.getByTestId("month-prev"));
    await waitFor(() => expect(calls.length).toBe(3));
    expect(idx(new URLSearchParams(calls[2].search))).toBe(idx(start));
  });
});
