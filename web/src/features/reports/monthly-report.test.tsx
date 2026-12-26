import { describe, expect, it, vi } from "vitest";
import { pickOption } from "@/test/controls";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MonthlyReportView, monthlyReportCsv, NO_REQUISITIONS_MESSAGE } from "./MonthlyReportView";
import { MonthlyReportScreen } from "./MonthlyReportScreen";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { officer } from "@/test/fixtures";
import { router } from "@/test/navigation-mock";
import type { MonthlyReport } from "@/api/types";

const summary = [
  { materialId: 1, materialCode: "ST-001", materialName: "ปากกาไวท์บอร์ด สีน้ำเงิน", unit: "ด้าม", carriedOver: 36, received: 0, issued: 6, closing: 30, requested: 8 },
  { materialId: 3, materialCode: "PP-001", materialName: "กระดาษ A4 80 แกรม", unit: "รีม", carriedOver: 18, received: 0, issued: 18, closing: 0, requested: 20 },
  { materialId: 4, materialCode: "PP-002", materialName: "กระดาษ A3 80 แกรม", unit: "รีม", carriedOver: 12, received: 0, issued: 0, closing: 12, requested: 0 },
];

const november: MonthlyReport = {
  year: 2026,
  month: 11,
  purchaseRequestCount: 2,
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
const september: MonthlyReport = { year: 2026, month: 9, purchaseRequestCount: 0, summary, requisitions: [] };

describe("MonthlyReportView (S-09)", () => {
  it("renders the summary table with carried over / received / issued / closing", () => {
    render(<MonthlyReportView report={november} mode="summary" />);
    const rows = screen.getAllByTestId("summary-row");
    expect(rows.map((row) => row.getAttribute("data-code"))).toEqual(["PP-001", "ST-001", "PP-002"]);
    expect(within(rows[1]).getByTestId("carried-over")).toHaveTextContent("36");
    expect(within(rows[1]).getByTestId("carried-over")).toHaveAttribute("data-label", "ยอดตั้งต้น");
    expect(within(rows[1]).getByTestId("issued")).toHaveTextContent("6");
    expect(within(rows[1]).getByTestId("closing")).toHaveTextContent("30");
    expect(within(rows[1]).getByTestId("closing")).toHaveAttribute("data-label", "ยอดคงเหลือ");
    expect(screen.getByText("สรุปยอดวัสดุ พฤศจิกายน 2569")).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "รหัสวัสดุ", "ชื่อวัสดุ", "หน่วยนับ", "ยอดตั้งต้น", "รับเข้า", "ยอดจ่ายจริง", "ยอดคงเหลือ",
    ]);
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

  it("is read-only for the department head: no link to the officer's requisition page", async () => {
    render(<MonthlyReportView report={november} mode="requisitions" canOpenRequisition={false} />);
    const row = screen.getByTestId("report-requisition-row");
    expect(row).toHaveTextContent("REQ-");
    expect(screen.queryByTestId("report-requisition-link")).toBeNull();
    await userEvent.click(within(row).getByText("SC2-305"));
    expect(router.push).not.toHaveBeenCalled();
  });

  it("shows an empty state in the requisitions view", () => {
    render(<MonthlyReportView report={september} mode="requisitions" />);
    expect(screen.getByTestId("report-empty")).toHaveTextContent("ไม่พบใบเบิกวัสดุที่จ่ายแล้วในเดือนที่เลือก");
    expect(NO_REQUISITIONS_MESSAGE).toBe("ไม่พบใบเบิกวัสดุที่จ่ายแล้วในเดือนที่เลือก");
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
    expect(screen.queryByTestId("month-select")).toBeNull();
    await userEvent.click(screen.getByTestId("period-select"));
    await userEvent.click(screen.getByTestId("year-select"));
    const yearOptions = (await screen.findAllByRole("option")).map((o) => Number(o.textContent));
    expect(yearOptions.every((y) => y > 2500)).toBe(true);
    await userEvent.keyboard("{Escape}");

    await pickOption("month-select", "พฤศจิกายน");
    await userEvent.click(screen.getByRole("tab", { name: "รายงานวัสดุตามใบเบิก" }));
    await waitFor(() => expect(screen.getByTestId("report-requisition-row")).toBeInTheDocument());
    expect(screen.queryByTestId("report-summary")).toBeNull();
    expect(calls.at(-1)?.search).toContain("month=11");

    await userEvent.click(screen.getByTestId("period-select"));
    await pickOption("month-select", "กันยายน");
    expect(await screen.findByTestId("report-empty")).toHaveTextContent("ไม่พบใบเบิกวัสดุที่จ่ายแล้วในเดือนที่เลือก");
    await userEvent.click(screen.getByRole("tab", { name: "สรุปยอด" }));
    expect(screen.getByTestId("report-summary")).toBeInTheDocument();
  });

  it("prev / next buttons move by one month", async () => {
    const { calls } = mockFetch({ "GET /reports/monthly": { body: september } });
    renderWithProviders(<MonthlyReportScreen />, { user: officer });
    await screen.findByTestId("report-summary");
    const start = new URLSearchParams(calls[0].search);
    await userEvent.click(screen.getByTestId("period-select"));
    await userEvent.click(screen.getByTestId("month-next"));
    await waitFor(() => expect(calls.length).toBe(2));
    const next = new URLSearchParams(calls[1].search);
    const idx = (p: URLSearchParams) => Number(p.get("year")) * 12 + Number(p.get("month"));
    expect(idx(next) - idx(start)).toBe(1);
    await userEvent.click(screen.getByTestId("month-prev"));
    await waitFor(() => expect(calls.length).toBe(3));
    expect(idx(new URLSearchParams(calls[2].search))).toBe(idx(start));
  });

  it("shows monthly activity and low stock, and preserves the table tab when expanded and collapsed", async () => {
    mockFetch({ "GET /reports/monthly": { body: november } });
    renderWithProviders(<MonthlyReportScreen />, { user: officer });
    const lowStock = await screen.findByRole("list", { name: "วัสดุใกล้หมด" });
    expect(within(lowStock).getByText("0 รีม")).toBeVisible();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    const chart = screen.getByRole("list", { name: "ความต้องการวัสดุ" });
    expect(within(chart).getAllByRole("button").map((item) => item.getAttribute("aria-label"))).toEqual([
      "กระดาษ A4 80 แกรม 20 รีม",
      "ปากกาไวท์บอร์ด สีน้ำเงิน 8 ด้าม",
      "กระดาษ A3 80 แกรม 0 รีม",
    ]);
    const bar = within(chart).getByRole("button", { name: "ปากกาไวท์บอร์ด สีน้ำเงิน 8 ด้าม" });
    await userEvent.hover(bar);
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveTextContent("ปากกาไวท์บอร์ด สีน้ำเงิน");
    expect(tooltip).toHaveTextContent("ST-001");
    expect(tooltip).toHaveTextContent("8 ด้าม");
    expect(bar).toHaveAttribute("aria-pressed", "false");

    vi.spyOn(chart.parentElement!, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 50, 320, 150));
    vi.spyOn(tooltip, "offsetWidth", "get").mockReturnValue(192);
    vi.spyOn(tooltip, "offsetHeight", "get").mockReturnValue(48);
    fireEvent.pointerMove(bar, { clientX: 124, clientY: 74, pointerType: "mouse" });
    expect(tooltip).toHaveStyle({ transform: "translate(36px, 36px)" });
    fireEvent.pointerMove(bar, { clientX: 412, clientY: 192, pointerType: "mouse" });
    expect(tooltip).toHaveStyle({ transform: "translate(108px, 82px)" });

    await userEvent.unhover(bar);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(screen.getByText("ใบเบิกวัสดุที่จ่ายแล้ว").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText("คำขอจัดซื้อเพิ่มที่เสร็จสิ้น").nextElementSibling).toHaveTextContent("2");

    await userEvent.click(screen.getByRole("tab", { name: "รายงานวัสดุตามใบเบิก" }));
    const expand = screen.getByRole("button", { name: "ขยายตาราง" });
    expect(expand.textContent).toBe("");
    expect(expand).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(expand);
    expect(screen.queryByRole("list", { name: "วัสดุใกล้หมด" })).not.toBeInTheDocument();
    expect(screen.getByTestId("report-requisition-row")).toBeVisible();
    expect(screen.getByTestId("period-select").closest('[data-slot="card"]')).toBe(screen.getByTestId("report-requisition-row").closest('[data-slot="card"]'));

    const collapse = screen.getByRole("button", { name: "ย่อตาราง" });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(collapse);
    expect(screen.getByRole("list", { name: "วัสดุใกล้หมด" })).toBeVisible();
    expect(screen.getByTestId("report-requisition-row")).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "ขยายกราฟ" }));
    expect(screen.queryByTestId("report-requisition-row")).not.toBeInTheDocument();
    expect(screen.getByTestId("period-select").closest('[data-slot="card"]')).toBe(
      screen.getByRole("list", { name: "ความต้องการวัสดุ" }).closest('[data-slot="card"]'),
    );
    await userEvent.click(screen.getByRole("button", { name: "ย่อกราฟ" }));
    expect(screen.getByTestId("report-requisition-row")).toBeVisible();
  });
});

describe("monthlyReportCsv", () => {
  it("exports the summary and the requisition list with the table's columns", () => {
    const summaryRows = monthlyReportCsv(november, "summary");
    expect(summaryRows[0]).toEqual(["สรุปยอดวัสดุ พฤศจิกายน 2569"]);
    expect(summaryRows[1][3]).toBe("ยอดตั้งต้น");
    expect(summaryRows).toContainEqual(["ST-001", "ปากกาไวท์บอร์ด สีน้ำเงิน", "ด้าม", 36, 0, 6, 30]);
    const requisitionRows = monthlyReportCsv(november, "requisitions");
    expect(requisitionRows[2][1]).toBe("REQ-202611-0002");
    expect(requisitionRows[2][4]).toBe("ปากกาไวท์บอร์ด สีน้ำเงิน 6 ด้าม");
  });
});
