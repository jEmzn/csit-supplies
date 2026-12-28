import { describe, expect, it } from "vitest";
import { pickDate } from "@/test/controls";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MyRequisitionsScreen } from "./MyRequisitionsScreen";
import { OfficerRequisitionsScreen } from "./OfficerRequisitionsScreen";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { officer, requester } from "@/test/fixtures";
import { navState, router } from "@/test/navigation-mock";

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
    expect(screen.getByRole("columnheader", { name: "สถานะใบเบิก" })).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent("REQ-202612-0002");
    expect(rows[0]).toHaveTextContent("6 ธ.ค. 2569");
    expect(within(rows[0]).getByTestId("status-badge")).toHaveTextContent("ยังไม่ได้จัดเตรียม");
    expect(within(rows[1]).getByTestId("status-badge")).toHaveTextContent("กำลังจัดเตรียม");
    await userEvent.click(rows[0]);
    expect(router.push).toHaveBeenCalledWith("/requisitions/7");
  });

  it("empty state links to creating a requisition", async () => {
    mockFetch({ "GET /requisitions/mine": page([]) });
    renderWithProviders(<MyRequisitionsScreen />, { user: requester });
    expect(await screen.findByTestId("empty-state")).toHaveTextContent("ยังไม่มีใบเบิกวัสดุ");
  });

  it("shows an error state with retry", async () => {
    mockFetch({ "GET /requisitions/mine": { status: 500, body: { error: { code: "INTERNAL_ERROR", message: "เกิดข้อผิดพลาด กรุณาลองใหม่" } } } });
    renderWithProviders(<MyRequisitionsScreen />, { user: requester });
    expect(await screen.findByTestId("error-state")).toHaveTextContent("เกิดข้อผิดพลาด กรุณาลองใหม่");
  });
});

describe("OfficerRequisitionsScreen (S-07 list)", () => {
  it("defaults to the 'ยังไม่ได้จัดเตรียม' tab (status=PENDING) and shows the requester column", async () => {
    const { calls } = mockFetch({ "GET /requisitions": page([summary()]) });
    renderWithProviders(<OfficerRequisitionsScreen />, { user: officer });
    const row = await screen.findByTestId("requisition-row");
    expect(row).toHaveTextContent("อ.สมชาย ใจดี");
    expect(new URLSearchParams(calls[0].search).get("status")).toBe("PENDING");
    expect(screen.getByRole("tab", { name: "ยังไม่ได้จัดเตรียม" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(row);
    expect(router.push).toHaveBeenCalledWith("/officer/requisitions/7");
  });

  it("status tabs: กำลังจัดเตรียม / จัดเตรียมเสร็จสิ้น / ยกเลิก / ทั้งหมด", async () => {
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

  it("shows preparation and delivery progress separately and filters deliveries by stage and destination", async () => {
    const rows = ["PREPARED", "ASSIGNED", "OUT_FOR_DELIVERY", "DELIVERED"].map((status, index) =>
      summary({ status, id: index + 7, deliveryLocation: "SC2-305", fulfillmentMethod: "DELIVERY" }),
    );
    const { calls } = mockFetch({ "GET /requisitions": page(rows) });
    const { rerender } = renderWithProviders(<OfficerRequisitionsScreen />, { user: officer });
    await userEvent.click(screen.getByTestId("tab-PREPARED"));
    for (const row of await screen.findAllByTestId("requisition-row")) {
      expect(within(row).getByTestId("status-badge")).toHaveTextContent(/^จัดเตรียมเสร็จสิ้น$/);
    }

    await userEvent.click(screen.getByRole("tab", { name: "การจัดส่ง" }));
    expect(router.replace).toHaveBeenCalledWith("/officer/requisitions?tab=delivery", { scroll: false });
    navState.search = new URLSearchParams("tab=delivery");
    rerender(<OfficerRequisitionsScreen />);
    expect(screen.getByRole("tab", { name: "การจัดส่ง" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("tab", { name: "รอจัดส่ง" })).not.toBeInTheDocument();
    const deliveryRows = await screen.findAllByTestId("requisition-row");
    expect(deliveryRows.map((row) => within(row).getByTestId("status-badge").textContent)).toEqual([
      "รอจัดส่ง", "รอจัดส่ง", "กำลังจัดส่ง", "จัดส่งเสร็จสิ้น",
    ]);
    expect(deliveryRows[0]).toHaveTextContent("SC2-305");
    expect(within(deliveryRows[0]).getByTestId("requisition-link")).toHaveAttribute("href", "/officer/requisitions/7?tab=delivery");

    await userEvent.click(screen.getByRole("combobox", { name: "สถานะการจัดส่ง" }));
    await userEvent.click(await screen.findByRole("option", { name: "รอจัดส่ง" }));
    await userEvent.type(screen.getByPlaceholderText("ค้นหาสถานที่จัดส่ง"), "SC2-305");
    await waitFor(() => {
      const search = new URLSearchParams(calls.at(-1)!.search);
      expect(search.get("deliveryStatus")).toBe("WAITING");
      expect(search.get("location")).toBe("SC2-305");
      expect(search.has("status")).toBe(false);
    });
  });

  it("keeps live totals and only clears viewed terminal badges until new items arrive", async () => {
    const totals: Record<string, number> = { PENDING: 3, ACKNOWLEDGED: 2, PREPARED: 4, CANCELLED: 1, ALL: 10 };
    mockFetch({
      "GET /requisitions": ({ url }) => {
        const total = totals[url.searchParams.get("status") ?? "ALL"];
        return { body: { items: [], total, page: 1, pageSize: Number(url.searchParams.get("pageSize")) } };
      },
    });
    const view = renderWithProviders(<OfficerRequisitionsScreen />, { user: officer });
    for (const [status, count] of Object.entries(totals)) {
      expect(await screen.findByTestId(`tab-count-${status}`)).toHaveTextContent(String(count));
    }
    await userEvent.click(screen.getByTestId("tab-ACKNOWLEDGED"));
    expect(screen.getByTestId("tab-count-ACKNOWLEDGED")).toHaveTextContent("2");
    await userEvent.click(screen.getByTestId("tab-PREPARED"));
    await waitFor(() => expect(screen.queryByTestId("tab-count-PREPARED")).toBeNull());
    expect(screen.getByTestId("tab-count-CANCELLED")).toHaveTextContent("1");
    expect(screen.getByTestId("tab-count-ALL")).toHaveTextContent("6");
    await userEvent.click(screen.getByTestId("tab-CANCELLED"));
    await waitFor(() => expect(screen.queryByTestId("tab-count-CANCELLED")).toBeNull());

    view.unmount();
    const { client } = renderWithProviders(<OfficerRequisitionsScreen />, { user: officer });
    expect(await screen.findByTestId("tab-count-ALL")).toHaveTextContent("5");
    expect(screen.queryByTestId("tab-count-PREPARED")).toBeNull();
    expect(screen.queryByTestId("tab-count-CANCELLED")).toBeNull();

    totals.ACKNOWLEDGED = 1;
    totals.PREPARED = 5;
    totals.CANCELLED = 2;
    totals.ALL = 11;
    await act(async () => { await client.invalidateQueries({ queryKey: ["requisitions"] }); });
    expect(await screen.findByTestId("tab-count-PREPARED")).toHaveTextContent("1");
    expect(screen.getByTestId("tab-count-ACKNOWLEDGED")).toHaveTextContent("1");
    expect(screen.getByTestId("tab-count-ALL")).toHaveTextContent("6");

    await userEvent.click(screen.getByTestId("tab-ALL"));
    await waitFor(() => expect(screen.getByTestId("tab-count-ALL")).toHaveTextContent("4"));
    expect(screen.queryByTestId("tab-count-PREPARED")).toBeNull();
    expect(screen.queryByTestId("tab-count-CANCELLED")).toBeNull();
    await userEvent.click(screen.getByTestId("tab-PENDING"));
    expect(screen.getByTestId("tab-count-ALL")).toHaveTextContent("4");

    totals.PENDING = 0;
    totals.ACKNOWLEDGED = 0;
    totals.ALL = 7;
    await act(async () => { await client.invalidateQueries({ queryKey: ["requisitions"] }); });
    await waitFor(() => expect(screen.queryByTestId("tab-count-ALL")).toBeNull());
  });

  it("filters: month, requester, location, number are sent to the API (FR-14)", async () => {
    const { calls } = mockFetch({ "GET /requisitions": page([summary()]) });
    renderWithProviders(<OfficerRequisitionsScreen />, { user: officer });
    await screen.findByTestId("requisition-row");
    await userEvent.type(screen.getByPlaceholderText("ค้นหาชื่อผู้เบิก"), "สมชาย");
    await userEvent.type(screen.getByPlaceholderText("ค้นหาสถานที่ใช้งาน"), "SC2");
    await userEvent.type(screen.getByPlaceholderText("ค้นหาเลขที่ใบเบิกวัสดุ"), "REQ-2026");
    await pickDate("filter-month", "2026-12");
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
    expect(await screen.findByTestId("empty-state")).toHaveTextContent("ไม่พบใบเบิกวัสดุ");
  });
});
