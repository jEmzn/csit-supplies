import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider } from "@tanstack/react-query";
import { LoginScreen } from "./LoginScreen";
import { AuthProvider } from "@/providers/AuthProvider";
import { AuthGate } from "./AuthGate";
import { RequesterProfileScreen } from "./RequesterProfileScreen";
import { AppShell } from "@/components/layout/AppShell";
import { OfficerRequisitionsScreen } from "@/features/requisitions/OfficerRequisitionsScreen";
import { RequesterStatusScreen } from "@/features/status/RequesterStatusScreen";
import { ToastProvider } from "@/providers/ToastProvider";
import { getToken, setToken } from "@/api/client";
import { makeClient, mockFetch, renderWithProviders } from "@/test/utils";
import { head, officer, requester } from "@/test/fixtures";
import { navState, router } from "@/test/navigation-mock";

function renderWithRealAuth(ui: React.ReactElement) {
  const client = makeClient();
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider duration={0}>
        <AuthProvider>{ui}</AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe("LoginScreen (S-01)", () => {
  it("logs in, stores the token and goes to the role's home page (requester)", async () => {
    const { calls } = mockFetch({ "POST /auth/login": { body: { token: "jwt-1", user: requester } } });
    renderWithRealAuth(<LoginScreen />);
    await userEvent.type(await screen.findByTestId("login-email"), "requester1@demo.local");
    await userEvent.type(screen.getByTestId("login-password"), "demo1234");
    await userEvent.click(screen.getByTestId("login-submit"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/requisitions/new"));
    expect(getToken()).toBe("jwt-1");
    expect(calls[0].body).toEqual({ email: "requester1@demo.local", password: "demo1234" });
    expect(calls[0].headers.Authorization).toBeUndefined();
  });

  it("officer goes to /officer/requisitions", async () => {
    mockFetch({ "POST /auth/login": { body: { token: "jwt-2", user: officer } } });
    renderWithRealAuth(<LoginScreen />);
    await userEvent.type(await screen.findByTestId("login-email"), "officer@demo.local");
    await userEvent.type(screen.getByTestId("login-password"), "demo1234");
    await userEvent.click(screen.getByTestId("login-submit"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/officer/requisitions"));
  });

  it("wrong password: shows the server message under the form and stores no token", async () => {
    mockFetch({ "POST /auth/login": { status: 401, body: { error: { code: "INVALID_CREDENTIALS", message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" } } } });
    renderWithRealAuth(<LoginScreen />);
    await userEvent.type(await screen.findByTestId("login-email"), "x@y.z");
    await userEvent.type(screen.getByTestId("login-password"), "bad");
    await userEvent.click(screen.getByTestId("login-submit"));
    expect(await screen.findByTestId("login-error")).toHaveTextContent("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
    expect(getToken()).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("validates empty fields without calling the API", async () => {
    const { fetch } = mockFetch({});
    renderWithRealAuth(<LoginScreen />);
    await userEvent.click(await screen.findByTestId("login-submit"));
    expect(screen.getByText("กรุณากรอกอีเมล")).toBeInTheDocument();
    expect(screen.getByText("กรุณากรอกรหัสผ่าน")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("demo account chips fill the form", async () => {
    mockFetch({});
    renderWithRealAuth(<LoginScreen />);
    await userEvent.click(await screen.findByTestId("demo-account-officer"));
    expect(screen.getByTestId("login-email")).toHaveValue("officer@demo.local");
    expect(screen.getByTestId("login-password")).toHaveValue("demo1234");
  });

  it("offers the courier demo accounts", async () => {
    mockFetch({});
    renderWithRealAuth(<LoginScreen />);
    expect(await screen.findByTestId("demo-account-courier2")).toHaveTextContent("ผู้จัดส่งวัสดุ (คุณวันดี)");
    await userEvent.click(screen.getByTestId("demo-account-courier1"));
    expect(screen.getByTestId("login-email")).toHaveValue("courier1@demo.local");
    expect(screen.getByTestId("login-password")).toHaveValue("demo1234");
  });

  it("an already signed-in user is redirected away from /login (token validated with /auth/me)", async () => {
    setToken("jwt-ok");
    mockFetch({ "GET /auth/me": { body: officer } });
    renderWithRealAuth(<LoginScreen />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/officer/requisitions"));
  });
});

describe("AuthProvider + AuthGate (route guard)", () => {
  it("no token -> redirected to /login", async () => {
    mockFetch({});
    navState.pathname = "/requisitions/new";
    renderWithRealAuth(
      <AuthGate>
        <p>secret</p>
      </AuthGate>,
    );
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("secret")).toBeNull();
  });

  it("invalid / expired token on refresh: GET /auth/me 401 -> token removed -> /login", async () => {
    setToken("expired");
    mockFetch({ "GET /auth/me": { status: 401, body: { error: { code: "UNAUTHORIZED", message: "กรุณาเข้าสู่ระบบ" } } } });
    navState.pathname = "/requisitions/new";
    renderWithRealAuth(
      <AuthGate>
        <p>secret</p>
      </AuthGate>,
    );
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(getToken()).toBeNull();
  });

  it("requester typing an officer URL is redirected to the requester home page", async () => {
    setToken("jwt");
    mockFetch({ "GET /auth/me": { body: requester } });
    navState.pathname = "/officer/reports/monthly";
    renderWithRealAuth(
      <AuthGate>
        <p>officer-only</p>
      </AuthGate>,
    );
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/requisitions/new"));
    expect(screen.queryByText("officer-only")).toBeNull();
  });

  it("officer typing a requester URL is redirected to /officer/requisitions", async () => {
    setToken("jwt");
    mockFetch({ "GET /auth/me": { body: officer } });
    navState.pathname = "/requisitions/new";
    renderWithRealAuth(
      <AuthGate>
        <p>requester-only</p>
      </AuthGate>,
    );
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/officer/requisitions"));
  });

  it("department head typing an officer URL is redirected to /head/dashboard", async () => {
    setToken("jwt");
    mockFetch({ "GET /auth/me": { body: head } });
    navState.pathname = "/officer/stock";
    renderWithRealAuth(
      <AuthGate>
        <p>officer-only</p>
      </AuthGate>,
    );
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/head/dashboard"));
  });

  it("allowed route renders children", async () => {
    setToken("jwt");
    mockFetch({ "GET /auth/me": { body: officer } });
    navState.pathname = "/officer/stock";
    renderWithRealAuth(
      <AuthGate>
        <p>stock page</p>
      </AuthGate>,
    );
    expect(await screen.findByText("stock page")).toBeInTheDocument();
  });

  it("a 401 from any API call logs the user out (central handler)", async () => {
    setToken("jwt");
    mockFetch({
      "GET /auth/me": { body: requester },
      "GET /rooms": { status: 401, body: { error: { code: "UNAUTHORIZED", message: "กรุณาเข้าสู่ระบบ" } } },
    });
    navState.pathname = "/requisitions/new";
    const { api } = await import("@/api/endpoints");
    renderWithRealAuth(
      <AuthGate>
        <button onClick={() => api.rooms().catch(() => undefined)}>load</button>
      </AuthGate>,
    );
    await userEvent.click(await screen.findByText("load"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(getToken()).toBeNull();
  });
});

describe("AppShell menu by role (FR-03)", () => {
  it("requester menu", async () => {
    mockFetch({
      "GET /notifications": { body: { items: [], unreadCount: 0 } },
      "GET /requisitions/mine": { body: { items: [], total: 0, page: 1, pageSize: 20 } },
    });
    navState.pathname = "/requisitions/status";
    renderWithProviders(<AppShell><RequesterStatusScreen /></AppShell>, { user: requester });
    const nav = screen.getByTestId("requester-header-nav");
    expect(screen.getByRole("banner")).toContainElement(nav);
    expect(nav).toHaveTextContent("เบิกวัสดุ");
    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual(["เบิกวัสดุ", "ประวัติ", "แต้มสะสม", "โปรไฟล์"]);
    expect(nav).not.toHaveTextContent("รายงานวัสดุรายเดือน");
    expect(screen.queryByTestId("officer-sidebar")).not.toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(screen.getByTestId("user-name")).toHaveTextContent("อ.สมชาย ใจดี");
    expect(screen.getByTestId("user-menu-toggle")).toHaveAccessibleDescription(`${requester.name} ผู้เบิก`);
    expect(screen.getByTestId("nav-item-status")).toHaveAttribute("aria-current", "page");
    expect(screen.getByTestId("notification-bell")).toBeInTheDocument();
  });

  it("matches the requisition tab total in the sidebar even when the bell is different", async () => {
    const requisitionTotals: Record<string, number> = { PENDING: 0, ACKNOWLEDGED: 2, PREPARED: 10, CANCELLED: 2 };
    const purchaseTotals: Record<string, number> = { PENDING: 0, IN_PROGRESS: 1, DONE: 2 };
    localStorage.setItem(`csit:requisitions:viewed-counts:${officer.id}`, JSON.stringify({ PREPARED: 10, CANCELLED: 2 }));
    mockFetch({
      "GET /notifications": { body: { items: [], unreadCount: 10, unreadByRefType: { REQUISITION: 9, PURCHASE_REQUEST: 1 } } },
      "GET /requisitions": ({ url }) => ({ body: { items: [], total: requisitionTotals[url.searchParams.get("status") ?? "PENDING"], page: 1, pageSize: 1 } }),
      "GET /purchase-requests": ({ url }) => ({ body: { items: [], total: purchaseTotals[url.searchParams.get("status") ?? "PENDING"], page: 1, pageSize: 1 } }),
    });
    navState.pathname = "/officer/requisitions";
    const { client } = renderWithProviders(<AppShell><OfficerRequisitionsScreen /></AppShell>, { user: officer });
    const nav = screen.getByTestId("main-nav");
    expect(screen.getByTestId("officer-sidebar")).toContainElement(nav);
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    expect(within(nav).getAllByRole("link")[0]).toHaveTextContent("รายงานวัสดุรายเดือน");
    expect(nav).toHaveTextContent("ใบเบิกวัสดุ");
    expect(nav).toHaveTextContent("คลังวัสดุ");
    expect(nav).toHaveTextContent("รายงานวัสดุรายเดือน");
    expect(nav).not.toHaveTextContent("แจ้งจัดซื้อเพิ่ม");
    expect(screen.getByTestId("nav-officer-requisitions")).toHaveAttribute("aria-current", "page");
    expect(screen.getByTestId("user-menu-toggle")).toHaveAccessibleDescription(`${officer.name} เจ้าหน้าที่พัสดุ`);
    const requisitions = within(screen.getByTestId("nav-officer-requisitions"));
    const purchases = within(screen.getByTestId("nav-officer-purchases"));
    expect(await requisitions.findByTestId("nav-item-count")).toHaveTextContent("2");
    expect(await purchases.findByTestId("nav-item-count")).toHaveTextContent("3");
    expect(await screen.findByTestId("tab-count-ALL")).toHaveTextContent("2");
    expect(await screen.findByTestId("notification-badge")).toHaveTextContent("10");

    requisitionTotals.PREPARED = 11;
    await act(async () => { await client.invalidateQueries({ queryKey: ["requisitions"] }); });
    await waitFor(() => {
      expect(screen.getByTestId("tab-count-ALL")).toHaveTextContent("3");
      expect(requisitions.getByTestId("nav-item-count")).toHaveTextContent("3");
    });
    await userEvent.click(screen.getByTestId("tab-PREPARED"));
    await waitFor(() => expect(requisitions.getByTestId("nav-item-count")).toHaveTextContent("2"));
    expect(screen.getByTestId("tab-count-ALL")).toHaveTextContent("2");
    const collapse = screen.getByRole("button", { name: "ย่อแถบด้านข้าง" });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(collapse);
    expect(screen.getByRole("button", { name: "ขยายแถบด้านข้าง" })).toHaveAttribute("aria-expanded", "false");
    expect(within(nav).getByRole("link", { name: "รายงานวัสดุรายเดือน" })).toHaveAttribute("href", "/officer/reports/monthly");
    expect(requisitions.getByTestId("nav-item-count")).toHaveTextContent("2");
    expect(purchases.getByTestId("nav-item-count")).toHaveTextContent("3");
    await userEvent.click(screen.getByRole("button", { name: "ขยายแถบด้านข้าง" }));
    expect(screen.getByRole("button", { name: "ย่อแถบด้านข้าง" })).toHaveAttribute("aria-expanded", "true");
  });

  it("offers the requester links and confirmed logout in the account menu and drawer", async () => {
    mockFetch({ "GET /notifications": { body: { items: [], unreadCount: 0 } } });
    const { auth } = renderWithProviders(<AppShell>content</AppShell>, { user: requester });
    await userEvent.click(screen.getByTestId("user-menu-toggle"));
    expect(await screen.findByTestId("user-info")).toHaveTextContent(requester.name);
    expect(within(screen.getByTestId("user-info")).getByText("ผู้เบิก")).toBeInTheDocument();
    const items = within(screen.getByRole("menu")).getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["เบิกวัสดุ", "ประวัติ", "แต้มสะสม", "โปรไฟล์", "ออกจากระบบ"]);
    expect(items[3]).toHaveAttribute("href", "/profile");
    await userEvent.click(screen.getByTestId("logout"));
    expect(auth.logout).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByTestId("confirm-modal-cancel"));
    expect(auth.logout).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId("menu-toggle"));
    const mobileNav = within(screen.getByTestId("mobile-nav"));
    expect(mobileNav.getAllByRole("link").map((item) => item.textContent)).toEqual(["เบิกวัสดุ", "ประวัติ", "แต้มสะสม", "โปรไฟล์"]);
    expect(mobileNav.getByRole("link", { name: "โปรไฟล์" })).toHaveAttribute("href", "/profile");
    const mobileUser = screen.getByTestId("mobile-user-info");
    expect(mobileUser).toHaveTextContent(requester.name);
    expect(within(mobileUser).getByText("ผู้เบิก")).toBeInTheDocument();
    await userEvent.click(within(screen.getByTestId("mobile-menu")).getByRole("button", { name: "ออกจากระบบ" }));
    await userEvent.click(await screen.findByTestId("confirm-modal-confirm"));
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });

  it("saves requester profile fields and refreshes the name in the header", async () => {
    setToken("jwt");
    navState.pathname = "/profile";
    const updated = { ...requester, name: "สมชาย ใจดี", position: null };
    const { calls } = mockFetch({
      "GET /auth/me": { body: requester },
      "GET /notifications": { body: { items: [], unreadCount: 0 } },
      "PATCH /auth/me": { body: updated },
    });
    renderWithRealAuth(<AppShell><RequesterProfileScreen /></AppShell>);
    const form = within(await screen.findByRole("form", { name: "โปรไฟล์" }));
    const save = form.getByRole("button", { name: "บันทึกการเปลี่ยนแปลง" });
    const name = form.getByRole("textbox", { name: "ชื่อและนามสกุล" });
    expect(name).toHaveValue(requester.name);
    expect(form.getByLabelText("อีเมลสำหรับเข้าสู่ระบบ")).toHaveAttribute("readonly");
    expect(save).toBeDisabled();
    await userEvent.clear(name);
    await userEvent.click(save);
    expect(form.getByText("กรุณากรอกชื่อและนามสกุล")).toBeInTheDocument();
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
    await userEvent.type(name, " สมชาย ใจดี ");
    await userEvent.clear(form.getByLabelText("ตำแหน่ง"));
    await userEvent.click(save);
    await waitFor(() => expect(screen.getByTestId("user-name")).toHaveTextContent(/^สมชาย ใจดี$/));
    expect(calls.find((call) => call.method === "PATCH")).toMatchObject({
      path: "/auth/me",
      body: { name: updated.name, position: null },
    });
    expect(name).toHaveValue(updated.name);
    expect(save).toBeDisabled();
  });

  it("logout through the real provider clears token and goes to /login", async () => {
    setToken("jwt");
    mockFetch({ "GET /auth/me": { body: requester }, "GET /notifications": { body: { items: [], unreadCount: 0 } } });
    navState.pathname = "/requisitions/new";
    const client = makeClient();
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <AuthProvider>
            <AuthGate>
              <AppShell>content</AppShell>
            </AuthGate>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>,
    );
    await userEvent.click(await screen.findByTestId("user-menu-toggle"));
    await userEvent.click(await screen.findByTestId("logout"));
    await userEvent.click(await screen.findByTestId("confirm-modal-confirm"));
    expect(getToken()).toBeNull();
    expect(router.replace).toHaveBeenCalledWith("/login");
  });
});

void vi;
