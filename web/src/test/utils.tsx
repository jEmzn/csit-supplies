import type { ReactElement, ReactNode } from "react";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/providers/AuthProvider";
import { ToastProvider } from "@/providers/ToastProvider";
import { DraftProvider } from "@/providers/DraftProvider";
import type { User } from "@/api/types";

export function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 }, mutations: { retry: false } } });
}

export function renderWithProviders(ui: ReactElement, opts: { user?: User | null; client?: QueryClient } = {}) {
  const client = opts.client ?? makeClient();
  const user = opts.user ?? null;
  const auth: AuthContextValue = {
    user,
    status: user ? "authed" : "anon",
    login: vi.fn(async () => user as User),
    updateProfile: vi.fn(async (body) => ({ ...user as User, ...body })),
    logout: vi.fn(),
  };
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ToastProvider duration={0}>
        <AuthContext.Provider value={auth}>
          <DraftProvider>{children}</DraftProvider>
        </AuthContext.Provider>
      </ToastProvider>
    </QueryClientProvider>
  );
  return { client, auth, ...render(ui, { wrapper: Wrapper }) };
}

/* ---------- fetch mocking ---------- */
export type Handler = (req: { url: URL; method: string; body: unknown }) => { status?: number; body?: unknown } | Promise<{ status?: number; body?: unknown }>;

export interface FetchCall {
  method: string;
  path: string;
  search: string;
  headers: Record<string, string>;
  body: unknown;
}

/**
 * Stub global fetch. Keys look like "GET /materials" (path relative to the API base URL).
 * Returns the recorded calls.
 */
export function mockFetch(routes: Record<string, Handler | { status?: number; body?: unknown }>) {
  const calls: FetchCall[] = [];
  const impl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? "GET").toUpperCase();
    const path = url.pathname.replace(/^\/api\/v1/, "");
    // multipart bodies (FormData) are kept as-is so tests can inspect the fields / files
    const body = init?.body instanceof FormData ? init.body : init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, search: url.search, headers: (init?.headers ?? {}) as Record<string, string>, body });
    const route = routes[`${method} ${path}`];
    if (!route) {
      return new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: `no mock for ${method} ${path}` } }), { status: 404 });
    }
    const out = typeof route === "function" ? await route({ url, method, body }) : route;
    const status = out.status ?? 200;
    if (status === 204) return new Response(null, { status });
    return new Response(JSON.stringify(out.body ?? null), { status, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", impl);
  return { calls, fetch: impl };
}
