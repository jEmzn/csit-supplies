import { apiFetch } from "./client";
import type {
  AcknowledgeRequisitionRequest,
  Category,
  CreatePurchaseRequestRequest,
  CreateRequisitionRequest,
  CreateStockReceiptRequest,
  LoginResponse,
  Material,
  MaterialPage,
  MonthlyReport,
  NotificationList,
  PurchaseRequest,
  PurchaseRequestPage,
  PurchaseRequestStatus,
  Requisition,
  RequisitionStatus,
  RequisitionSummaryPage,
  Room,
  StockReceipt,
  StockReceiptPage,
  User,
} from "./types";

export interface MaterialQuery {
  q?: string;
  categoryId?: number | null;
  sort?: "name" | "frequency";
  page?: number;
  pageSize?: number;
}

export interface OfficerRequisitionQuery {
  month?: string;
  requester?: string;
  location?: string;
  number?: string;
  status?: RequisitionStatus | "";
  page?: number;
  pageSize?: number;
}

export const api = {
  /* auth */
  login: (email: string, password: string) =>
    apiFetch<LoginResponse>("/auth/login", {
      method: "POST",
      body: { email, password },
      skipAuthRedirect: true,
    }),
  me: () => apiFetch<User>("/auth/me"),

  /* master */
  categories: () => apiFetch<Category[]>("/categories"),
  rooms: () => apiFetch<Room[]>("/rooms"),
  materials: (q: MaterialQuery = {}, signal?: AbortSignal) =>
    apiFetch<MaterialPage>("/materials", { query: { ...q }, signal }),
  /** Convenience: every material (the demo has a small catalogue). */
  allMaterials: async (): Promise<Material[]> => {
    const page = await apiFetch<MaterialPage>("/materials", { query: { pageSize: 100 } });
    return page.items;
  },

  /* requisitions */
  createRequisition: (body: CreateRequisitionRequest) =>
    apiFetch<Requisition>("/requisitions", { method: "POST", body }),
  myRequisitions: (page = 1, pageSize = 50) =>
    apiFetch<RequisitionSummaryPage>("/requisitions/mine", { query: { page, pageSize } }),
  requisitions: (q: OfficerRequisitionQuery = {}) =>
    apiFetch<RequisitionSummaryPage>("/requisitions", { query: { ...q } }),
  requisition: (id: number) => apiFetch<Requisition>(`/requisitions/${id}`),
  cancelRequisition: (id: number) =>
    apiFetch<Requisition>(`/requisitions/${id}/cancel`, { method: "POST" }),
  acknowledgeRequisition: (id: number, body: AcknowledgeRequisitionRequest) =>
    apiFetch<Requisition>(`/requisitions/${id}/acknowledge`, { method: "POST", body }),
  prepareRequisition: (id: number) =>
    apiFetch<Requisition>(`/requisitions/${id}/prepare`, { method: "POST" }),

  /* purchase requests */
  createPurchaseRequest: (body: CreatePurchaseRequestRequest) =>
    apiFetch<PurchaseRequest>("/purchase-requests", { method: "POST", body }),
  myPurchaseRequests: (page = 1, pageSize = 50) =>
    apiFetch<PurchaseRequestPage>("/purchase-requests/mine", { query: { page, pageSize } }),
  purchaseRequests: (status?: PurchaseRequestStatus | "", page = 1, pageSize = 50) =>
    apiFetch<PurchaseRequestPage>("/purchase-requests", { query: { status, page, pageSize } }),
  purchaseRequest: (id: number) => apiFetch<PurchaseRequest>(`/purchase-requests/${id}`),
  cancelPurchaseRequest: (id: number) =>
    apiFetch<PurchaseRequest>(`/purchase-requests/${id}/cancel`, { method: "POST" }),
  updatePurchaseRequestStatus: (id: number, status: Exclude<PurchaseRequestStatus, "PENDING" | "CANCELLED">) =>
    apiFetch<PurchaseRequest>(`/purchase-requests/${id}/status`, {
      method: "PATCH",
      body: { status },
    }),

  /* stock */
  createStockReceipt: (body: CreateStockReceiptRequest) =>
    apiFetch<StockReceipt>("/stock-receipts", { method: "POST", body }),
  stockReceipts: (materialId?: number | null, page = 1, pageSize = 50) =>
    apiFetch<StockReceiptPage>("/stock-receipts", {
      query: { materialId: materialId ?? undefined, page, pageSize },
    }),

  /* notifications */
  notifications: () => apiFetch<NotificationList>("/notifications"),
  markNotificationRead: (id: number) =>
    apiFetch<void>(`/notifications/${id}/read`, { method: "POST" }),

  /* reports */
  monthlyReport: (year: number, month: number) =>
    apiFetch<MonthlyReport>("/reports/monthly", { query: { year, month } }),
};
