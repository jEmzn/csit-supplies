import { expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { purchaseRequest, requester, requisition } from "@/test/fixtures";
import { navState, router } from "@/test/navigation-mock";
import { AppShell } from "@/components/layout/AppShell";
import { RequesterStatusScreen } from "./RequesterStatusScreen";

it("switches between requisitions and purchase requests through one status page", async () => {
  mockFetch({
    "GET /requisitions/mine": { body: { items: [], total: 0, page: 1, pageSize: 20 } },
    "GET /purchase-requests/mine": { body: { items: [purchaseRequest()], total: 1, page: 1, pageSize: 20 } },
  });
  const { rerender } = renderWithProviders(<RequesterStatusScreen />, { user: requester });
  const tabs = within(screen.getByRole("tablist", { name: "รายการ" }));
  expect(tabs.getByRole("tab", { name: "ใบเบิกวัสดุของฉัน", selected: true })).toBeInTheDocument();
  expect(await screen.findByText("ยังไม่มีใบเบิกวัสดุ")).toBeInTheDocument();

  await userEvent.click(tabs.getByRole("tab", { name: "คำขอจัดซื้อเพิ่มของฉัน" }));
  expect(router.replace).toHaveBeenCalledWith("/requisitions/status?tab=purchases", { scroll: false });
  navState.search = new URLSearchParams("tab=purchases");
  rerender(<RequesterStatusScreen />);
  expect(tabs.getByRole("tab", { name: "คำขอจัดซื้อเพิ่มของฉัน", selected: true })).toBeInTheDocument();
  expect(await screen.findByTestId("purchase-row")).toBeInTheDocument();
  expect(screen.queryByText("ไทม์ไลน์รายการที่กำลังดำเนินการ")).not.toBeInTheDocument();
});

it("combines text and status filters across history pages", async () => {
  const pending = requisition({ id: 10, number: "REQ-202612-0004" });
  const preparing = requisition({
    id: 7,
    number: "REQ-202612-0002",
    location: "SC2-301",
    status: "ACKNOWLEDGED",
    acknowledgedAt: "2026-12-06T11:30:00+07:00",
  });
  const prepared = requisition({ id: 9, number: "REQ-202612-0003", status: "PREPARED" });
  const cancelled = requisition({ id: 8, number: "REQ-202612-0001", status: "CANCELLED" });
  const rows = [pending, prepared, cancelled, preparing].map((item) => ({ ...item, itemCount: item.items.length }));
  const archived = Array.from({ length: 97 }, (_, index) => ({ ...rows[1], id: index + 11 }));
  const history = [...rows.slice(0, 3), ...archived, rows[3]];
  mockFetch({
    "GET /notifications": { body: { items: [], unreadCount: 0 } },
    "GET /requisitions/mine": ({ url }) => {
      const page = Number(url.searchParams.get("page"));
      const pageSize = Number(url.searchParams.get("pageSize"));
      return { body: { items: history.slice((page - 1) * pageSize, page * pageSize), total: history.length, page, pageSize } };
    },
  });
  navState.pathname = "/requisitions/status";
  renderWithProviders(<AppShell><RequesterStatusScreen /></AppShell>, { user: requester });
  for (const navigation of ["main-nav", "requester-header-nav"]) {
    expect(within(screen.getByTestId(navigation)).getByRole("link", { name: "รายการ", current: "page" })).toBeInTheDocument();
  }

  expect(await screen.findByText(pending.number)).toBeInTheDocument();
  await userEvent.type(screen.getByRole("searchbox", { name: "ค้นหารายการ" }), "sc2-301");
  expect(await screen.findByText(preparing.number)).toBeInTheDocument();
  expect(screen.getAllByTestId("requisition-row")).toHaveLength(1);
  expect(screen.queryByText(pending.number)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "ตัวกรองรายการ" }));
  const mobileFilters = within(await screen.findByRole("dialog", { name: "ตัวกรองรายการ" }));
  await userEvent.click(mobileFilters.getByRole("combobox", { name: "สถานะใบเบิก" }));
  await userEvent.click(await screen.findByRole("option", { name: "ยกเลิก" }));
  expect(await screen.findByText("ไม่พบรายการที่ตรงกับการค้นหา")).toBeInTheDocument();
  await userEvent.click(mobileFilters.getByRole("button", { name: "ล้างตัวกรอง" }));
  expect(await screen.findByText(pending.number)).toBeInTheDocument();
});
