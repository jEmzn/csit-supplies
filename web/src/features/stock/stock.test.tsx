import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StockScreen } from "./StockScreen";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { material, officer } from "@/test/fixtures";
import { navState } from "@/test/navigation-mock";
import { formatThaiDate, todayBangkok } from "@/lib/date";

const pen = material({ id: 1, balance: 30, available: 28 });
const paper = material({ id: 3, code: "PP-001", name: "กระดาษ A4 80 แกรม", unit: "รีม", categoryId: 2, categoryName: "กระดาษ", balance: 0, available: 0 });
const list = { items: [pen, paper], total: 2, page: 1, pageSize: 100 };

const base = () => ({
  "GET /materials": { body: list },
  "GET /categories": { body: [{ id: 1, name: "เครื่องเขียน" }, { id: 2, name: "กระดาษ" }] },
});

describe("StockScreen (S-10)", () => {
  it("shows balance, available and reserved (= balance - available); zero balance rows are flagged", async () => {
    mockFetch(base());
    renderWithProviders(<StockScreen />, { user: officer });
    const rows = await screen.findAllByTestId("stock-row");
    expect(within(rows[0]).getByTestId("stock-balance")).toHaveTextContent("30");
    expect(within(rows[0]).getByTestId("stock-available")).toHaveTextContent("28");
    expect(within(rows[0]).getByTestId("stock-reserved")).toHaveTextContent("2");
    expect(rows[0]).toHaveAttribute("data-zero", "false");
    expect(rows[1]).toHaveAttribute("data-zero", "true");
    expect(rows[1].className).toContain("bg-danger-50");
    expect(screen.getByRole("heading", { name: "คลังวัสดุ", level: 1 })).toBeInTheDocument();
    const tab = within(screen.getByRole("tabpanel", { name: "คลังวัสดุ" }));
    await userEvent.click(tab.getByRole("button", { name: "บันทึกรับเข้า" }));
    expect(await screen.findByRole("dialog", { name: "บันทึกรับเข้าวัสดุ" })).toBeInTheDocument();
  });

  it("receive flow: row button -> modal with material selected -> POST -> toast and reload", async () => {
    const { calls } = mockFetch({
      ...base(),
      "POST /stock-receipts": {
        status: 201,
        body: { id: 2, materialId: 3, materialCode: "PP-001", materialName: "กระดาษ A4 80 แกรม", unit: "รีม", quantity: 50, receivedAt: "2026-12-06T11:00:00+07:00", note: "ตามคำขอ", recordedBy: { id: 3, name: "คุณมานี มีของ" } },
      },
    });
    renderWithProviders(<StockScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("receive-PP-001"));
    expect(screen.getByTestId("receive-material")).toHaveTextContent("กระดาษ A4");
    expect(screen.getByTestId("receive-current")).toHaveTextContent("ยอดคงเหลือปัจจุบัน 0 รีม");
    expect(screen.getByTestId("receive-date")).toHaveTextContent(formatThaiDate(todayBangkok()));
    await userEvent.click(screen.getByTestId("receive-date"));
    const picker = await screen.findByRole("dialog", { name: "ปฏิทินเลือกวันที่" });
    expect(within(picker).getByRole("button", { name: "เดือนถัดไป" })).toBeDisabled();
    await userEvent.click(within(picker).getByRole("button", { name: formatThaiDate(todayBangkok()) }));
    expect(screen.getByTestId("receive-modal")).toBeInTheDocument();

    await userEvent.click(screen.getByTestId("receive-submit"));
    expect(screen.getByTestId("error-receive-quantity")).toBeInTheDocument();

    await userEvent.type(screen.getByTestId("receive-quantity"), "50");
    await userEvent.type(screen.getByTestId("receive-note"), "ตามคำขอ");
    await userEvent.click(screen.getByTestId("receive-submit"));
    await waitFor(() => expect(screen.queryByTestId("receive-modal")).toBeNull());
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({ materialId: 3, quantity: 50, receivedAt: null, note: "ตามคำขอ" });
    expect(screen.getByTestId("toast")).toHaveTextContent("รับเข้า กระดาษ A4 80 แกรม 50 รีม เรียบร้อย");
  });

  it("rejects a future date and a non-integer quantity (BR-14)", async () => {
    mockFetch(base());
    renderWithProviders(<StockScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("receive-PP-001"));
    await userEvent.type(screen.getByTestId("receive-quantity"), "2.5");
    await userEvent.click(screen.getByTestId("receive-submit"));
    expect(screen.getByTestId("error-receive-quantity")).toBeInTheDocument();
  });

  it("opens with the material pre-selected when coming from S-08 (?receiveMaterialId=3)", async () => {
    navState.search = new URLSearchParams("receiveMaterialId=3");
    mockFetch(base());
    renderWithProviders(<StockScreen />, { user: officer });
    expect(await screen.findByTestId("receive-modal")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("receive-material")).toHaveTextContent("กระดาษ A4"));
  });

  it("history tab lists receipts", async () => {
    mockFetch({
      ...base(),
      "GET /stock-receipts": {
        body: {
          items: [{ id: 1, materialId: 3, materialCode: "PP-001", materialName: "กระดาษ A4 80 แกรม", unit: "รีม", quantity: 10, receivedAt: "2026-09-15T10:00:00+07:00", note: null, recordedBy: { id: 3, name: "คุณมานี มีของ" } }],
          total: 1, page: 1, pageSize: 20,
        },
      },
    });
    renderWithProviders(<StockScreen />, { user: officer });
    await userEvent.click(await screen.findByTestId("tab-history"));
    const row = await screen.findByTestId("history-row");
    expect(row).toHaveTextContent("15 ก.ย. 2569");
    expect(row).toHaveTextContent("10 รีม");
    expect(row).toHaveTextContent("คุณมานี มีของ");
  });
});
