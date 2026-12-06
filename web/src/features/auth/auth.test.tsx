import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider } from "@tanstack/react-query";
import { LoginScreen } from "./LoginScreen";
import { AuthProvider } from "@/providers/AuthProvider";
import { AuthGate } from "@/components/AuthGate";
import { AppShell } from "@/components/AppShell";
import { ToastProvider } from "@/providers/ToastProvider";
import { getToken, setToken } from "@/api/client";
import { makeClient, mockFetch, renderWithProviders } from "@/test/utils";
import { officer, requester } from "@/test/fixtures";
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
    mockFetch({ "GET /notifications": { body: { items: [], unreadCount: 0 } } });
    navState.pathname = "/requisitions/new";
    renderWithProviders(<AppShell>content</AppShell>, { user: requester });
    const nav = screen.getByTestId("main-nav");
    expect(nav).toHaveTextContent("เบิกวัสดุ");
    expect(nav).toHaveTextContent("ใบเบิกของฉัน");
    expect(nav).toHaveTextContent("แจ้งจัดซื้อเพิ่ม");
    expect(nav).toHaveTextContent("คำขอจัดซื้อของฉัน");
    expect(nav).not.toHaveTextContent("รายงานรายเดือน");
    expect(screen.getByTestId("user-name")).toHaveTextContent("อ.สมชาย ใจดี");
    expect(screen.getByTestId("nav-new-requisition")).toHaveAttribute("aria-current", "page");
    expect(screen.getByTestId("notification-bell")).toBeInTheDocument();
  });

  it("officer menu with the pending-requisition count", async () => {
    mockFetch({
      "GET /notifications": { body: { items: [], unreadCount: 0 } },
      "GET /requisitions": { body: { items: [], total: 3, page: 1, pageSize: 1 } },
    });
    navState.pathname = "/officer/requisitions";
    renderWithProviders(<AppShell>content</AppShell>, { user: officer });
    const nav = screen.getByTestId("main-nav");
    expect(nav).toHaveTextContent("ใบเบิกวัสดุ");
    expect(nav).toHaveTextContent("ยอดคงเหลือ / รับเข้า");
    expect(nav).toHaveTextContent("รายงานรายเดือน");
    expect(nav).not.toHaveTextContent("แจ้งจัดซื้อเพิ่ม");
    expect(await screen.findByTestId("pending-count")).toHaveTextContent("3");
  });

  it("logout button calls logout; mobile menu toggles", async () => {
    mockFetch({ "GET /notifications": { body: { items: [], unreadCount: 0 } } });
    const { auth } = renderWithProviders(<AppShell>content</AppShell>, { user: requester });
    await userEvent.click(screen.getByTestId("logout"));
    expect(auth.logout).toHaveBeenCalledTimes(1);

    expect(screen.queryByTestId("mobile-nav")).toBeNull();
    await userEvent.click(screen.getByTestId("menu-toggle"));
    expect(screen.getByTestId("mobile-nav")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("logout-mobile"));
    expect(auth.logout).toHaveBeenCalledTimes(2);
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
    await userEvent.click(await screen.findByTestId("logout"));
    expect(getToken()).toBeNull();
    expect(router.replace).toHaveBeenCalledWith("/login");
  });
});

void vi;
