import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DeliveryJob } from "@/api/types";
import { courier, deliveryRequisition } from "@/test/fixtures";
import { navState, router } from "@/test/navigation-mock";
import { mockFetch, renderWithProviders } from "@/test/utils";
import { todayBangkok } from "@/lib/date";
import { CourierDeliveriesScreen, CourierHistoryScreen, groupByDue } from "./CourierDeliveriesScreen";
import { CourierDeliveryDetailScreen } from "./CourierDeliveryDetailScreen";
import { validateDeliverForm } from "./deliver-form";

const job = (over: Partial<DeliveryJob> = {}): DeliveryJob => ({
  id: 7,
  number: "REQ-202612-0002",
  requester: { id: 1, name: "อ.สมชาย ใจดี" },
  status: "PREPARED",
  itemCount: 2,
  location: "ห้องพักอาจารย์ SC2-310",
  date: "2026-12-08",
  slot: "MORNING",
  handoverMethod: "DROP_OFF",
  note: null,
  courier: null,
  preparedAt: "2026-12-06T14:00:00+07:00",
  deliveredAt: null,
  due: "TODAY",
  ...over,
});
const page = (items: DeliveryJob[]) => ({ body: { items, total: items.length, page: 1, pageSize: 50 } });
const notifications = { body: { items: [], unreadCount: 0 } };
const ready = { body: { available: true } };
const notReady = { body: { available: false } };

describe("courier queue (UC-10)", () => {
  it("groups jobs into overdue / today / upcoming, keeping the API order", () => {
    const groups = groupByDue([job({ id: 1, due: "TODAY" }), job({ id: 2, due: "UPCOMING" }), job({ id: 3, due: "OVERDUE" }), job({ id: 4, due: "TODAY" })]);
    expect(groups.map((g) => [g.due, g.jobs.map((j) => j.id)])).toEqual([["OVERDUE", [3]], ["TODAY", [1, 4]], ["UPCOMING", [2]]]);
  });

  it("shows the queue with counts and switches to my jobs", async () => {
    mockFetch({
      "GET /notifications": notifications,
      "GET /couriers/me/availability": ready,
      "GET /deliveries": ({ url }) => (url.searchParams.get("scope") === "mine"
        ? page([job({ id: 9, number: "REQ-202612-0009", status: "ASSIGNED", courier: { id: 4, name: courier.name } })])
        : page([job({ id: 1 }), job({ id: 2, number: "REQ-202612-0005", due: "UPCOMING", slot: "AFTERNOON", handoverMethod: "HAND_OVER" })])),
    });
    renderWithProviders(<CourierDeliveriesScreen />, { user: courier });
    const today = await screen.findByTestId("due-TODAY");
    expect(within(today).getByTestId("delivery-job")).toHaveTextContent("ห้องพักอาจารย์ SC2-310");
    expect(within(today).getByTestId("delivery-job")).toHaveTextContent("ช่วงเช้า");
    expect(within(today).getByTestId("delivery-job")).toHaveAttribute("href", "/courier/deliveries/1");
    expect(within(screen.getByTestId("due-UPCOMING")).getByTestId("delivery-job")).toHaveTextContent("ส่งถึงมือ");
    await waitFor(() => expect(screen.getByTestId("tab-mine")).toHaveTextContent("งานของฉัน (1)"));
    await userEvent.click(screen.getByTestId("tab-mine"));
    expect(await screen.findByText("REQ-202612-0009")).toBeInTheDocument();
    expect(screen.getByTestId("status-badge")).toHaveTextContent("ผู้จัดส่งรับงานแล้ว");
  });

  it("shows an empty queue and the delivery history", async () => {
    mockFetch({
      "GET /notifications": notifications,
      "GET /couriers/me/availability": ready,
      "GET /deliveries": ({ url }) => (url.searchParams.get("scope") === "history"
        ? page([job({ status: "DELIVERED", due: null, deliveredAt: "2026-12-08T10:00:00+07:00", handoverMethod: "HAND_OVER" })])
        : page([])),
    });
    const { unmount } = renderWithProviders(<CourierDeliveriesScreen />, { user: courier });
    expect(await screen.findByTestId("deliveries-empty")).toHaveTextContent("ยังไม่มีงานจัดส่งในคิว");
    unmount();
    renderWithProviders(<CourierHistoryScreen />, { user: courier });
    const history = await screen.findByTestId("delivery-history");
    expect(history).toHaveTextContent("จัดส่งแล้ว");
    expect(history).toHaveTextContent("จัดส่งเมื่อ");
  });
});

describe("courier job detail (UC-10)", () => {
  const assigned = (date: string) => deliveryRequisition({ status: "ASSIGNED" }, { date, courier: { id: 4, name: courier.name }, assignedAt: "2026-12-07T08:00:00+07:00" });

  it("accepts a job from the queue", async () => {
    navState.params = { id: "7" };
    const { calls } = mockFetch({
      "GET /notifications": notifications,
      "GET /couriers/me/availability": ready,
      "GET /deliveries/7": { body: deliveryRequisition() },
      "POST /deliveries/7/accept": { body: assigned(todayBangkok()) },
      "GET /deliveries": page([]),
    });
    renderWithProviders(<CourierDeliveryDetailScreen />, { user: courier });
    expect(await screen.findByTestId("delivery-requester")).toHaveTextContent("อ.สมชาย ใจดี");
    expect(screen.getByTestId("delivery-items")).toHaveTextContent("2 ด้าม");
    await waitFor(() => expect(screen.getByTestId("accept-delivery")).toBeEnabled());
    await userEvent.click(screen.getByTestId("accept-delivery"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("start-delivery")).toBeEnabled();
    expect(calls.some((c) => c.method === "POST" && c.path === "/deliveries/7/accept")).toBe(true);
    expect(screen.getByTestId("toast")).toHaveTextContent("รับงาน REQ-202612-0002 แล้ว");
  });

  it("cannot start before the wanted date; can release the job back to the queue", async () => {
    navState.params = { id: "7" };
    mockFetch({
      "GET /notifications": notifications,
      "GET /couriers/me/availability": ready,
      "GET /deliveries/7": { body: assigned("2099-01-01") },
      "POST /deliveries/7/release": { body: deliveryRequisition() },
      "GET /deliveries": page([]),
    });
    renderWithProviders(<CourierDeliveryDetailScreen />, { user: courier });
    expect(await screen.findByTestId("start-delivery")).toBeDisabled();
    expect(screen.getByTestId("not-yet-due")).toHaveTextContent("เริ่มจัดส่งได้ตั้งแต่วันที่");
    await userEvent.click(screen.getByTestId("release-delivery"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/courier/deliveries"));
  });

  it("shows the 409 reason when another courier took the job first", async () => {
    navState.params = { id: "7" };
    mockFetch({
      "GET /notifications": notifications,
      "GET /couriers/me/availability": ready,
      "GET /deliveries/7": { body: deliveryRequisition() },
      "POST /deliveries/7/accept": { status: 409, body: { error: { code: "INVALID_STATUS_TRANSITION", message: "มีผู้จัดส่งรับงานนี้ไปแล้ว" } } },
      "GET /deliveries": page([]),
    });
    renderWithProviders(<CourierDeliveryDetailScreen />, { user: courier });
    await waitFor(() => expect(screen.getByTestId("accept-delivery")).toBeEnabled());
    await userEvent.click(screen.getByTestId("accept-delivery"));
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(await screen.findByTestId("status-notice")).toHaveTextContent("มีผู้จัดส่งรับงานนี้ไปแล้ว");
  });

  it("drop-off: needs 1 evidence photo before confirming (multipart)", async () => {
    navState.params = { id: "7" };
    const out = deliveryRequisition({ status: "OUT_FOR_DELIVERY" }, { courier: { id: 4, name: courier.name }, outForDeliveryAt: "2026-12-08T09:00:00+07:00" });
    const { calls } = mockFetch({
      "GET /notifications": notifications,
      "GET /couriers/me/availability": ready,
      "GET /deliveries/7": { body: out },
      "POST /deliveries/7/deliver": { body: { ...out, status: "DELIVERED" } },
      "GET /deliveries": page([]),
    });
    renderWithProviders(<CourierDeliveryDetailScreen />, { user: courier });
    expect(await screen.findByTestId("deliver-method")).toHaveTextContent("วางไว้ ณ จุดที่ระบุ");
    expect(screen.queryByTestId("drop-spot")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId("confirm-delivery"));
    expect(screen.getByTestId("error-photos")).toHaveTextContent("กรุณาแนบรูปหลักฐาน 1 รูป");
    expect(calls.some((c) => c.method === "POST")).toBe(false);

    const photo = new File(["x"], "spot.jpg", { type: "image/jpeg" });
    await userEvent.upload(screen.getByTestId("photo-input"), photo);
    expect(screen.getAllByTestId("photo-preview")).toHaveLength(1);
    expect(screen.queryByTestId("add-photo")).not.toBeInTheDocument();
    await userEvent.type(screen.getByTestId("result-note"), "วางไว้ใต้โต๊ะ");
    await userEvent.click(screen.getByTestId("confirm-delivery"));
    await waitFor(() => expect(calls.some((c) => c.path === "/deliveries/7/deliver")).toBe(true));
    const form = calls.find((c) => c.path === "/deliveries/7/deliver")!.body as FormData;
    expect(form.get("handoverResult")).toBeNull();
    expect(form.get("note")).toBe("วางไว้ใต้โต๊ะ");
    expect(form.getAll("photos")).toHaveLength(1);
  });

  it("hand-over: no photo field; confirms without a photo", async () => {
    navState.params = { id: "7" };
    const out = deliveryRequisition({ status: "OUT_FOR_DELIVERY" }, { handoverMethod: "HAND_OVER", courier: { id: 4, name: courier.name } });
    const { calls } = mockFetch({
      "GET /notifications": notifications,
      "GET /couriers/me/availability": ready,
      "GET /deliveries/7": { body: out },
      "POST /deliveries/7/deliver": { body: { ...out, status: "DELIVERED" } },
      "GET /deliveries": page([]),
    });
    renderWithProviders(<CourierDeliveryDetailScreen />, { user: courier });
    const method = await screen.findByTestId("deliver-method");
    expect(method).toHaveTextContent("ส่งถึงมือ");
    expect(method).toHaveTextContent("ติดต่อผู้เบิกนอกระบบ");
    expect(screen.queryByTestId("photo-input")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId("confirm-delivery"));
    await waitFor(() => expect(calls.some((c) => c.path === "/deliveries/7/deliver")).toBe(true));
    const form = calls.find((c) => c.path === "/deliveries/7/deliver")!.body as FormData;
    expect(form.getAll("photos")).toHaveLength(0);
  });
});

describe("courier availability (BR-D10)", () => {
  it("switches between not ready and ready", async () => {
    const { calls } = mockFetch({
      "GET /notifications": notifications,
      "GET /couriers/me/availability": notReady,
      "PUT /couriers/me/availability": ({ body }) => ({ body }),
      "GET /deliveries": page([job()]),
    });
    renderWithProviders(<CourierDeliveriesScreen />, { user: courier });
    await waitFor(() => expect(screen.getByTestId("availability-status")).toHaveTextContent("ไม่พร้อมรับงาน"));
    expect(await screen.findByTestId("delivery-job")).toBeInTheDocument(); // the queue stays visible
    const toggle = screen.getByRole("switch", { name: "พร้อมรับงาน" });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await waitFor(() => expect(toggle).toBeChecked());
    expect(screen.getByTestId("availability-status")).toHaveTextContent(/^พร้อมรับงาน$/);
    expect(calls.find((c) => c.method === "PUT")!.body).toEqual({ available: true });
  });

  it("keeps the old status when saving fails", async () => {
    mockFetch({
      "GET /notifications": notifications,
      "GET /couriers/me/availability": ready,
      "PUT /couriers/me/availability": { status: 500, body: { error: { code: "INTERNAL_ERROR", message: "เกิดข้อผิดพลาด กรุณาลองใหม่" } } },
      "GET /deliveries": page([]),
    });
    renderWithProviders(<CourierDeliveriesScreen />, { user: courier });
    const toggle = await screen.findByRole("switch");
    await waitFor(() => expect(toggle).toBeChecked());
    await userEvent.click(toggle);
    expect(await screen.findByTestId("toast")).toHaveTextContent("เกิดข้อผิดพลาด");
    expect(toggle).toBeChecked();
  });

  it("not ready: the job opens but accepting is disabled with the reason", async () => {
    navState.params = { id: "7" };
    mockFetch({
      "GET /notifications": notifications,
      "GET /couriers/me/availability": notReady,
      "GET /deliveries/7": { body: deliveryRequisition() },
    });
    renderWithProviders(<CourierDeliveryDetailScreen />, { user: courier });
    expect(await screen.findByTestId("accept-not-ready")).toHaveTextContent("ไม่พร้อมรับงาน");
    expect(screen.getByTestId("accept-delivery")).toBeDisabled();
  });

  it("not ready: a job already taken can still be started or released", async () => {
    navState.params = { id: "7" };
    mockFetch({
      "GET /notifications": notifications,
      "GET /couriers/me/availability": notReady,
      "GET /deliveries/7": { body: deliveryRequisition({ status: "ASSIGNED" }, { date: todayBangkok(), courier: { id: 4, name: courier.name } }) },
    });
    renderWithProviders(<CourierDeliveryDetailScreen />, { user: courier });
    expect(await screen.findByTestId("start-delivery")).toBeEnabled();
    expect(screen.getByTestId("release-delivery")).toBeEnabled();
    expect(screen.queryByTestId("accept-not-ready")).not.toBeInTheDocument();
  });
});

describe("deliver form validation", () => {
  const file = (size = 10) => new File([new Uint8Array(size)], "a.jpg", { type: "image/jpeg" });
  it("mirrors the server rules (BR-D7)", () => {
    expect(validateDeliverForm({ note: "", photo: null }, "HAND_OVER")).toEqual({});
    expect(validateDeliverForm({ note: "", photo: null }, "DROP_OFF")).toEqual({ photos: "กรุณาแนบรูปหลักฐาน 1 รูป" });
    expect(validateDeliverForm({ note: "", photo: file() }, "DROP_OFF")).toEqual({});
    expect(validateDeliverForm({ note: "", photo: file(6 * 1024 * 1024) }, "DROP_OFF")).toEqual({ photos: "รูปต้องมีขนาดไม่เกิน 5 MB" });
  });
});
