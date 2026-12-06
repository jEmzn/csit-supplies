import { describe, expect, it, vi } from "vitest";
import {
  ApiError,
  TOKEN_KEY,
  apiFetch,
  buildQuery,
  clearToken,
  errorMessage,
  getApiBaseUrl,
  getToken,
  parseErrorPayload,
  setToken,
  setUnauthorizedHandler,
} from "./client";
import { api } from "./endpoints";
import { mockFetch } from "@/test/utils";

describe("API base URL", () => {
  it("defaults to the local back-end", () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");
    expect(getApiBaseUrl()).toBe("http://localhost:3000/api/v1");
  });
  it("honours NEXT_PUBLIC_API_BASE_URL and trims trailing slashes", () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "http://localhost:4010/");
    expect(getApiBaseUrl()).toBe("http://localhost:4010");
    vi.unstubAllEnvs();
  });
});

describe("token storage", () => {
  it("uses localStorage key csit_token", () => {
    expect(TOKEN_KEY).toBe("csit_token");
    setToken("abc");
    expect(localStorage.getItem("csit_token")).toBe("abc");
    expect(getToken()).toBe("abc");
    clearToken();
    expect(getToken()).toBeNull();
  });
});

describe("buildQuery", () => {
  it("skips empty values and encodes the rest", () => {
    expect(buildQuery({ q: "ปากกา", categoryId: undefined, page: 1, sort: "", flag: false })).toBe(
      `?q=${encodeURIComponent("ปากกา")}&page=1&flag=false`,
    );
    expect(buildQuery({})).toBe("");
    expect(buildQuery()).toBe("");
  });
});

describe("apiFetch", () => {
  it("attaches the Bearer token and sends JSON bodies", async () => {
    setToken("tok-123");
    const { calls } = mockFetch({ "POST /requisitions": { status: 201, body: { id: 1 } } });
    await apiFetch("/requisitions", { method: "POST", body: { type: "OFFICIAL" } });
    expect(calls[0].headers.Authorization).toBe("Bearer tok-123");
    expect(calls[0].headers["Content-Type"]).toBe("application/json");
    expect(calls[0].body).toEqual({ type: "OFFICIAL" });
  });

  it("does not send Authorization when there is no token", async () => {
    const { calls } = mockFetch({ "GET /rooms": { body: [] } });
    await apiFetch("/rooms");
    expect(calls[0].headers.Authorization).toBeUndefined();
  });

  it("appends query params to the URL", async () => {
    const { calls } = mockFetch({ "GET /materials": { body: { items: [], total: 0, page: 1, pageSize: 20 } } });
    await api.materials({ q: "A4", categoryId: 2, sort: "frequency" });
    expect(calls[0].search).toBe("?q=A4&categoryId=2&sort=frequency");
  });

  it("returns undefined for 204 responses", async () => {
    mockFetch({ "POST /notifications/5/read": { status: 204 } });
    await expect(api.markNotificationRead(5)).resolves.toBeUndefined();
  });

  it("on 401 clears the token and calls the unauthorized handler (logout -> /login)", async () => {
    setToken("expired");
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    mockFetch({ "GET /auth/me": { status: 401, body: { error: { code: "UNAUTHORIZED", message: "กรุณาเข้าสู่ระบบ" } } } });
    await expect(api.me()).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED", message: "กรุณาเข้าสู่ระบบ" });
    expect(getToken()).toBeNull();
    expect(handler).toHaveBeenCalledTimes(1);
    setUnauthorizedHandler(null);
  });

  it("does NOT trigger logout for a failed login (INVALID_CREDENTIALS)", async () => {
    setToken("keep");
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    mockFetch({ "POST /auth/login": { status: 401, body: { error: { code: "INVALID_CREDENTIALS", message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" } } } });
    await expect(api.login("a@b.c", "x")).rejects.toMatchObject({ code: "INVALID_CREDENTIALS", message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
    expect(handler).not.toHaveBeenCalled();
    expect(getToken()).toBe("keep");
    setUnauthorizedHandler(null);
  });

  it("parses VALIDATION_ERROR details", async () => {
    mockFetch({
      "POST /requisitions": {
        status: 400,
        body: { error: { code: "VALIDATION_ERROR", message: "ข้อมูลไม่ถูกต้อง", details: [{ field: "otherLocation", message: "กรุณาระบุสถานที่" }] } },
      },
    });
    const err = (await apiFetch("/requisitions", { method: "POST", body: {} }).catch((e) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(400);
    expect(err.details).toEqual([{ field: "otherLocation", message: "กรุณาระบุสถานที่" }]);
    expect(err.fieldMessage("otherLocation")).toBe("กรุณาระบุสถานที่");
    expect(err.fieldMessage("nope")).toBeUndefined();
  });

  it("parses INSUFFICIENT_AVAILABLE items", async () => {
    mockFetch({
      "POST /requisitions": {
        status: 409,
        body: {
          error: {
            code: "INSUFFICIENT_AVAILABLE",
            message: "ยอดที่เบิกได้ไม่พอ",
            items: [{ materialId: 12, materialName: "แฟลชไดรฟ์", requestedQty: 1, available: 0 }],
          },
        },
      },
    });
    const err = (await apiFetch("/requisitions", { method: "POST", body: {} }).catch((e) => e)) as ApiError;
    expect(err.code).toBe("INSUFFICIENT_AVAILABLE");
    expect(err.items[0]).toMatchObject({ materialId: 12, available: 0 });
  });

  it("turns network failures into a Thai ApiError (status 0)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err = (await apiFetch("/rooms").catch((e) => e)) as ApiError;
    expect(err.status).toBe(0);
    expect(err.code).toBe("NETWORK_ERROR");
    expect(err.message).toContain("ไม่สามารถเชื่อมต่อ");
  });

  it("uses a friendly message for a 500 without a JSON body", () => {
    const err = parseErrorPayload(500, null);
    expect(err.code).toBe("INTERNAL_ERROR");
    expect(err.message).toBe("เกิดข้อผิดพลาด กรุณาลองใหม่");
  });

  it("errorMessage handles ApiError and unknown values", () => {
    expect(errorMessage(new ApiError({ status: 409, code: "X", message: "ข้อความ" }))).toBe("ข้อความ");
    expect(errorMessage(new Error("boom"))).toBe("เกิดข้อผิดพลาด กรุณาลองใหม่");
  });
});
