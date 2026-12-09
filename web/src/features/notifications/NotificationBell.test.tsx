import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotificationBell } from "./NotificationBell";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { notification, officer, requester } from "@/test/fixtures";
import { navState, router } from "@/test/navigation-mock";

const unread = notification({ id: 31, type: "NEW_REQUISITION", refId: 7, message: "ใบเบิกวัสดุใหม่ REQ-202612-0007 จาก อ.สมชาย ใจดี: ปากกา 12 ด้าม" });
const read = notification({ id: 2, type: "PURCHASE_REQUEST_DONE", refType: "PURCHASE_REQUEST", refId: 1, isRead: true, message: "คำขอจัดซื้อเพิ่ม ปากกา 12 ด้าม ดำเนินการเสร็จสิ้นแล้ว" });

afterEach(() => {
  vi.useRealTimers();
});

describe("NotificationBell (C-01)", () => {
  it("shows the unread count badge from GET /notifications", async () => {
    mockFetch({ "GET /notifications": { body: { items: [unread, read], unreadCount: 2 } } });
    renderWithProviders(<NotificationBell />, { user: officer });
    expect(await screen.findByTestId("notification-badge")).toHaveTextContent("2");
    expect(screen.getByTestId("notification-bell")).toHaveAccessibleName("การแจ้งเตือน ยังไม่อ่าน 2 รายการ");
  });

  it("hides the badge when everything is read", async () => {
    const { calls } = mockFetch({ "GET /notifications": { body: { items: [read], unreadCount: 0 } } });
    renderWithProviders(<NotificationBell />, { user: officer });
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(screen.queryByTestId("notification-badge")).toBeNull();
  });

  it("lists notifications in a dropdown: unread are bold, with Thai type label and relative time", async () => {
    mockFetch({ "GET /notifications": { body: { items: [unread, read], unreadCount: 1 } } });
    renderWithProviders(<NotificationBell />, { user: officer });
    await screen.findByTestId("notification-badge");
    await userEvent.click(screen.getByTestId("notification-bell"));
    const items = await screen.findAllByTestId("notification-item");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveAttribute("data-read", "false");
    expect(items[1]).toHaveAttribute("data-read", "true");
    expect(items[0]).toHaveTextContent("ใบเบิกวัสดุใหม่");
    expect(items[0]).toHaveTextContent("REQ-202612-0007 · อ.สมชาย ใจดี");
    expect(items[0]).not.toHaveTextContent("ปากกา 12 ด้าม");
    expect(items[1]).toHaveTextContent("PR-0001");
    expect(items[0]).toHaveTextContent("เมื่อสักครู่");
    expect(items[0].querySelector(".font-bold")).not.toBeNull();
  });

  it("shows an empty message when there are no notifications", async () => {
    mockFetch({ "GET /notifications": { body: { items: [], unreadCount: 0 } } });
    renderWithProviders(<NotificationBell />, { user: officer });
    await userEvent.click(screen.getByTestId("notification-bell"));
    expect(await screen.findByTestId("notification-empty")).toHaveTextContent("ยังไม่มีการแจ้งเตือน");
  });

  it("clicking an unread item marks it read (POST) and navigates by type", async () => {
    const { calls } = mockFetch({
      "GET /notifications": { body: { items: [unread], unreadCount: 1 } },
      "POST /notifications/31/read": { status: 204 },
    });
    renderWithProviders(<NotificationBell />, { user: officer });
    await screen.findByTestId("notification-badge");
    await userEvent.click(screen.getByTestId("notification-bell"));
    await userEvent.click(await screen.findByTestId("notification-item"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/officer/requisitions/7"));
    expect(calls.some((c) => c.method === "POST" && c.path === "/notifications/31/read")).toBe(true);
    expect(screen.queryByTestId("notification-panel")).toBeNull();
  });

  it.each([
    ["REQUISITION_ACKNOWLEDGED", "REQUISITION", 5, "/requisitions/5"],
    ["REQUISITION_PREPARED", "REQUISITION", 5, "/requisitions/5"],
    ["PURCHASE_REQUEST_DONE", "PURCHASE_REQUEST", 1, "/requisitions/status?tab=purchases"],
    ["REQUISITION_AUTO_CREATED", "REQUISITION", 5, "/requisitions/5"],
  ] as const)("requester: %s navigates to %s", async (type, refType, refId, href) => {
    const n = notification({ id: 9, type, refType, refId, message: "ข้อความ" });
    mockFetch({ "GET /notifications": { body: { items: [n], unreadCount: 1 } }, "POST /notifications/9/read": { status: 204 } });
    renderWithProviders(<NotificationBell />, { user: requester });
    await screen.findByTestId("notification-badge");
    await userEvent.click(screen.getByTestId("notification-bell"));
    await userEvent.click(await screen.findByTestId("notification-item"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(href));
  });

  it("an already-read item navigates without calling the read endpoint", async () => {
    const { calls } = mockFetch({ "GET /notifications": { body: { items: [read], unreadCount: 0 } } });
    renderWithProviders(<NotificationBell />, { user: requester });
    await userEvent.click(screen.getByTestId("notification-bell"));
    await userEvent.click(await screen.findByTestId("notification-item"));
    expect(router.push).toHaveBeenCalledWith("/requisitions/status?tab=purchases");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("polls every 30 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { calls } = mockFetch({ "GET /notifications": { body: { items: [], unreadCount: 0 } } });
    renderWithProviders(<NotificationBell />, { user: officer });
    await waitFor(() => expect(calls.length).toBe(1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    await waitFor(() => expect(calls.length).toBe(2));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    await waitFor(() => expect(calls.length).toBe(3));
  });

  it("refetches when the route changes", async () => {
    const { calls } = mockFetch({ "GET /notifications": { body: { items: [], unreadCount: 0 } } });
    const { rerender } = renderWithProviders(<NotificationBell />, { user: officer });
    await waitFor(() => expect(calls.length).toBe(1));
    navState.pathname = "/officer/stock";
    rerender(<NotificationBell />);
    await waitFor(() => expect(calls.length).toBe(2));
  });

  it("refreshes data and shows popups only for newly submitted requests", async () => {
    let n = 0;
    const purchase = notification({ id: 32, type: "NEW_PURCHASE_REQUEST", refType: "PURCHASE_REQUEST", refId: 2, message: "คำขอจัดซื้อเพิ่มใหม่จาก อ.สมชาย ใจดี: ปากกา 12 ด้าม" });
    const statusUpdate = { ...read, id: 33, isRead: false };
    mockFetch({
      "GET /notifications": () => {
        n += 1;
        return { body: n === 1 ? { items: [read], unreadCount: 0 } : { items: [statusUpdate, purchase, unread, read], unreadCount: 3 } };
      },
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { client } = renderWithProviders(<NotificationBell />, { user: officer });
    const spy = vi.spyOn(client, "invalidateQueries");
    await waitFor(() => expect(n).toBe(1));
    expect(screen.queryByTestId("incoming-toast")).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: ["requisitions"] }));
    await waitFor(() => expect(screen.getAllByTestId("incoming-toast")).toHaveLength(2));
    const notices = screen.getAllByTestId("incoming-toast");
    const toaster = notices[0].closest("[data-sonner-toaster]");
    expect(toaster).toHaveAttribute("data-x-position", "center");
    expect(toaster).toHaveAttribute("data-y-position", "bottom");
    expect(notices.map((notice) => notice.textContent)).toEqual(expect.arrayContaining([
      "คำขอจัดซื้อเพิ่มใหม่ PR-0002",
      "ใบเบิกวัสดุใหม่ REQ-202612-0007",
    ]));
    expect(screen.getByTestId("notification-badge")).toHaveTextContent("3");
  });
});
