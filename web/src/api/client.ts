import { FEEDBACK_TEXT } from "@/constants/feedback";
import type { FieldError, InsufficientItem } from "./types";

export const TOKEN_KEY = "csit_token";
export const DEFAULT_API_BASE_URL = "http://localhost:3000/api/v1";

export function getApiBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL;
  return raw.replace(/\/+$/, "");
}

/* ---------- token storage ---------- */
export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
export function setToken(token: string): void {
  window.localStorage.setItem(TOKEN_KEY, token);
}
export function clearToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

/* ---------- 401 handler (registered by AuthProvider) ---------- */
type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

/* ---------- errors ---------- */
export class ApiError extends Error {
  status: number;
  code: string;
  details: FieldError[];
  items: InsufficientItem[];

  constructor(init: {
    status: number;
    code: string;
    message: string;
    details?: FieldError[];
    items?: InsufficientItem[];
  }) {
    super(init.message);
    this.name = "ApiError";
    this.status = init.status;
    this.code = init.code;
    this.details = init.details ?? [];
    this.items = init.items ?? [];
  }

  /** Message for the first validation detail of a given field (or prefix, e.g. "items[0]"). */
  fieldMessage(field: string): string | undefined {
    return this.details.find((d) => d.field === field)?.message;
  }
}

export const NETWORK_ERROR_MESSAGE = FEEDBACK_TEXT.networkError;
export const GENERIC_ERROR_MESSAGE = FEEDBACK_TEXT.genericError;

/** Message that is safe to show to a user for any thrown value. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message || GENERIC_ERROR_MESSAGE;
  return GENERIC_ERROR_MESSAGE;
}

/* ---------- request ---------- */
export type QueryValue = string | number | boolean | null | undefined;

export function buildQuery(params?: Record<string, QueryValue>): string {
  if (!params) return "";
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  query?: Record<string, QueryValue>;
  body?: unknown;
  /** Skip the global 401 -> logout behaviour (used by POST /auth/login). */
  skipAuthRedirect?: boolean;
  signal?: AbortSignal;
}

export async function apiFetch<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await requestApi(path, opts, "application/json");
  if (res.status === 204) return undefined as T;
  return res.json().catch(() => null) as Promise<T>;
}

export async function apiFetchPdf(path: string, opts: RequestOptions = {}) {
  const res = await requestApi(path, opts, "application/pdf");
  return {
    pdf: await res.blob(),
    revision: res.headers.get("X-Document-Revision"),
    filename: res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/i)?.[1],
  };
}

/** Authenticated binary download (e.g. delivery evidence photos, which need the Bearer token). */
export async function apiFetchBlob(path: string, opts: RequestOptions = {}): Promise<Blob> {
  const res = await requestApi(path, opts, "*/*");
  return res.blob();
}

async function requestApi(path: string, opts: RequestOptions, accept: string): Promise<Response> {
  const { method = "GET", query, body, skipAuthRedirect, signal } = opts;
  const url = `${getApiBaseUrl()}${path}${buildQuery(query)}`;

  const headers: Record<string, string> = { Accept: accept };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const formData = body instanceof FormData;
  if (body !== undefined && !formData) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: formData ? body : JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiError({ status: 0, code: "NETWORK_ERROR", message: NETWORK_ERROR_MESSAGE });
  }

  if (res.ok) return res;
  const payload: unknown = await res.json().catch(() => null);
  const err = parseErrorPayload(res.status, payload);
  if (res.status === 401 && !skipAuthRedirect) {
    clearToken();
    unauthorizedHandler?.();
  }
  throw err;
}

type ErrorPayload = {
  error?: {
    code?: string;
    message?: string;
    details?: FieldError[];
    items?: InsufficientItem[];
  };
};

export function parseErrorPayload(status: number, payload: unknown): ApiError {
  const e = (payload as ErrorPayload | null)?.error;
  if (e && typeof e === "object") {
    return new ApiError({
      status,
      code: e.code ?? "UNKNOWN",
      message: e.message || (status >= 500 ? GENERIC_ERROR_MESSAGE : FEEDBACK_TEXT.operationFailed),
      details: Array.isArray(e.details) ? e.details : [],
      items: Array.isArray(e.items) ? e.items : [],
    });
  }
  return new ApiError({
    status,
    code: status >= 500 ? "INTERNAL_ERROR" : "UNKNOWN",
    message: status >= 500 ? GENERIC_ERROR_MESSAGE : FEEDBACK_TEXT.operationFailed,
  });
}
