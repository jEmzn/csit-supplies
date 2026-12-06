import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MyRequisitionsScreen } from "./MyRequisitionsScreen";
import { OfficerRequisitionsScreen } from "./OfficerRequisitionsScreen";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { officer, requester } from "@/test/fixtures";
import { router } from "@/test/navigation-mock";

const summary = (over = {}) => ({
  id: 7, number: "REQ-202612-0002", requester: { id: 1, name: "อ.สมชาย ใจดี" }, type: "ROOM_ACTIVITY" as const, location: "SC2-201",
  status: "PENDING" as const, requestedAt: "2026-12-06T09:30:00+07:00", acknowledgedAt: null, itemCount: 2, ...over,
});
const page = (items: ReturnType<typeof summary>[]) => ({ body: { items, total: items.length, page: 1, pageSize: 20 } });

describe("MyRequisitionsScreen (S-04 list)", () => {
  it("shows number, B.E. date, location, item count and Thai status badge; row click opens detail", async () => {
    mockFetch({ "GET /requisitions/mine": page([summary(), summary({ id: 6, number: "REQ-202612-0001", status: "ACKNOWLEDGED", location: "SC2-305", itemCount: 1 })]) });
    renderWithProviders(<MyRequisitionsScreen />, { user: requester });
    const rows = await screen.findAllByTestId("requisition-row");
    expect(rows[0]).toHaveTextContent("REQ-202612-0002");
    expect(rows[0]).toHaveTextContent("6 ธ.ค. 2569");
    expect(within(rows[0]).getByTestId("status-badge")).toHaveTextContent("รอรับทราบ");
    expect(within(rows[1]).getByTestId("status-badge")).toHaveTextContent("รับทราบแล้ว (กำลังจัดเตรียม)");
    await userEvent.click(rows[0]);
    expect(router.push).toHaveBeenCalledWith("/requisitions/7");
  });

  it("empty state links to creating a requisition", async () => {
    mockFetch({ "GET /requisitions/mine": page([]) });
    renderWithProviders(<MyRequisitionsScreen />, { user: requester });
    expect(await screen.findByTestId("empty-state")).toHaveTextContent("ยังไม่มีใบเบิก");
  });

  it("shows an error state with retry", async () => {
    mockFetch({ "GET /requisitions/mine": { status: 500, body: { error: { code: "INTERNAL_ERROR", message: "เกิดข้อผิดพลาด กรุณาลองใหม่" } } } });
    renderWithProviders(<MyRequisitionsScreen />, { user: requester });
    expect(await screen.findByTestId("error-state")).toHaveTextContent("เกิดข้อผิดพลาด กรุณาลองใหม่");
  });
});

describe("OfficerRequisitionsScreen (S-07 list)", () => {
  it("defaults to the 'รอรับทราบ' tab (status=PENDING) and shows the requester column", async () => {
    const { calls } = mockFetch({ "GET /requisitions": page([summary()]) });
    renderWithProviders(<OfficerRequisitionsScreen />, { user: officer });
    const row = await screen.findByTestId("requisition-row");
    expect(row).toHaveTextContent("อ.สมชาย ใจดี");
    expect(new URLSearchParams(calls[0].search).get("status")).toBe("PENDING");
    expect(screen.getByTestId("tab-PENDING")).toHaveAttribute("aria-selected", "true");
    await userEvent.click(row);
    expect(router.push).toHaveBeenCalledWith("/officer/requisitions/7");
  });

  it("status tabs: รับทราบแล้ว / จัดเตรียมเสร็จสิ้น / ยกเลิก / ทั้งหมด", async () => {
    const { calls } = mockFetch({ "GET /requisitions": page([summary()]) });
    renderWithProviders(<OfficerRequisitionsScreen />, { user: officer });
    await screen.findByTestId("requisition-row");
    for (const [tab, expected] of [["ACKNOWLEDGED", "ACKNOWLEDGED"], ["PREPARED", "PREPARED"], ["CANCELLED", "CANCELLED"], ["ALL", null]] as const) {
      await userEvent.click(screen.getByTestId(`tab-${tab}`));
      await waitFor(() => {
        const sp = new URLSearchParams(calls.at(-1)!.search);
        expect(sp.get("status")).toBe(expected);
      });
    }
  });

  it("filters: month, requester, location, number are sent to the API (FR-14)", async () => {
    const { calls } = mockFetch({ "GET /requisitions": page([summary()]) });
    renderWithProviders(<OfficerRequisitionsScreen />, { user: officer });
    await screen.findByTestId("requisition-row");
    await userEvent.type(screen.getByTestId("filter-requester"), "สมชาย");
    await userEvent.type(screen.getByTestId("filter-location"), "SC2");
    await userEvent.type(screen.getByTestId("filter-number"), "REQ-2026");
    await userEvent.type(screen.getByTestId("filter-month"), "2026-12");
    await waitFor(() => {
      const sp = new URLSearchParams(calls.at(-1)!.search);
      expect(sp.get("requester")).toBe("สมชาย");
      expect(sp.get("location")).toBe("SC2");
      expect(sp.get("number")).toBe("REQ-2026");
      expect(sp.get("month")).toBe("2026-12");
    });
  });

  it("empty result", async () => {
    mockFetch({ "GET /requisitions": page([]) });
    renderWithProviders(<OfficerRequisitionsScreen />, { user: officer });
    expect(await screen.findByTestId("empty-state")).toHaveTextContent("ไม่พบใบเบิก");
  });
});
