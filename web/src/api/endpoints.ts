import { apiFetch, apiFetchBlob, apiFetchPdf } from "./client";
import type {
  AcknowledgeRequisitionRequest,
  Category,
  CreateMaterialRequest,
  CreatePurchaseRequestRequest,
  CreateRequisitionRequest,
  CourierReviewOfRequisition,
  CourierReviewSummary,
  CreateRewardRequest,
  Budget,
  CreateStockReceiptRequest,
  CourierAvailability,
  DeliveryJobPage,
  DashboardSummary,
  LoginResponse,
  Material,
  MaterialPage,
  MonthlyReport,
  NotificationList,
  OfficerCourierReviewPage,
  OfficerSupplyReviewPage,
  PointSummary,
  PointTransactionPage,
  PurchaseRequest,
  PurchaseRequestPage,
  PurchaseRequestStatus,
  ReceivedCourierReviewPage,
  Redemption,
  RedemptionPage,
  RedemptionStatus,
  Requisition,
  RequisitionSignatureSettings,
  RequisitionStatus,
  RequisitionSummaryPage,
  ReportBreakdown,
  RequesterBreakdown,
  Reward,
  Room,
  SavedCourierReview,
  SavedSupplyReview,
  SaveSupplyReviewRequest,
  StockReceipt,
  StockReceiptPage,
  SupplyReview,
  SupplyReviewSummary,
  UpdateMaterialRequest,
  UpdateProfileRequest,
  UpdateRequisitionLocationRequest,
  UpdateRewardRequest,
  User,
  YearlyReport,
} from "./types";

export interface MaterialQuery {
  q?: string;
  categoryId?: number | null;
  sort?: "name" | "frequency";
  page?: number;
  pageSize?: number;
  includeArchived?: boolean;
}

export interface OfficerRequisitionQuery {
  month?: string;
  requester?: string;
  location?: string;
  number?: string;
  status?: RequisitionStatus | "";
  /** Only prepared pickups that both sides have not confirmed yet. */
  awaitingReceipt?: boolean;
  page?: number;
  pageSize?: number;
}

interface OfficerPurchaseRequestQuery {
  status?: PurchaseRequestStatus;
  month?: string;
  requester?: string;
  location?: string;
  material?: string;
  page?: number;
  pageSize?: number;
}

async function listAllMaterials(includeArchived = false): Promise<Material[]> {
  const pageSize = 100;
  const query = includeArchived ? { pageSize, includeArchived: true } : { pageSize };
  const first = await apiFetch<MaterialPage>("/materials", { query });
  const rest = await Promise.all(Array.from({ length: Math.ceil(first.total / pageSize) - 1 }, (_, index) =>
    apiFetch<MaterialPage>("/materials", { query: { ...query, page: index + 2 } }),
  ));
  return [first, ...rest].flatMap((page) => page.items);
}

function materialPayload(body: UpdateMaterialRequest, image?: File) {
  if (!image) return body;
  const form = new FormData();
  for (const [field, value] of Object.entries(body)) {
    if (value !== undefined) form.set(field, value === null ? "" : String(value));
  }
  form.set("image", image);
  return form;
}

export type DeliveryScope = "queue" | "mine" | "history";

/** The handover method comes from the requisition (BR-D7): DROP_OFF sends 1 photo, HAND_OVER none. */
export interface DeliverRequest {
  note?: string;
  photos: File[];
}

function deliverPayload({ photos, ...fields }: DeliverRequest) {
  const form = new FormData();
  for (const [field, value] of Object.entries(fields)) if (value) form.set(field, value);
  for (const photo of photos) form.append("photos", photo);
  return form;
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
  updateProfile: (body: UpdateProfileRequest) => apiFetch<User>("/auth/me", { method: "PATCH", body }),

  /* master */
  categories: () => apiFetch<Category[]>("/categories"),
  rooms: () => apiFetch<Room[]>("/rooms"),
  materials: (q: MaterialQuery = {}, signal?: AbortSignal) =>
    apiFetch<MaterialPage>("/materials", { query: { ...q }, signal }),
  allMaterials: () => listAllMaterials(),
  materialsForReceiptHistory: () => listAllMaterials(true),
  createMaterial: (body: CreateMaterialRequest, image?: File) => apiFetch<Material>("/materials", { method: "POST", body: materialPayload(body, image) }),
  updateMaterial: (id: number, body: UpdateMaterialRequest, image?: File) => apiFetch<Material>(`/materials/${id}`, { method: "PATCH", body: materialPayload(body, image) }),
  removeMaterial: (id: number) => apiFetch<void>(`/materials/${id}`, { method: "DELETE" }),

  /* requisitions */
  createRequisition: (body: CreateRequisitionRequest, signature: File) => {
    const form = new FormData();
    form.set("requisition", JSON.stringify(body));
    form.set("signature", signature);
    return apiFetch<Requisition>("/requisitions", { method: "POST", body: form });
  },
  myRequisitions: (page = 1, pageSize = 50) =>
    apiFetch<RequisitionSummaryPage>("/requisitions/mine", { query: { page, pageSize } }),
  requisitions: (q: OfficerRequisitionQuery = {}) =>
    apiFetch<RequisitionSummaryPage>("/requisitions", { query: { ...q } }),
  requisition: (id: number) => apiFetch<Requisition>(`/requisitions/${id}`),
  updateRequisitionLocation: (id: number, body: UpdateRequisitionLocationRequest) =>
    apiFetch<Requisition>(`/requisitions/${id}/location`, { method: "PATCH", body }),
  cancelRequisition: (id: number) =>
    apiFetch<Requisition>(`/requisitions/${id}/cancel`, { method: "POST" }),
  acknowledgeRequisition: (id: number, body: AcknowledgeRequisitionRequest) =>
    apiFetch<Requisition>(`/requisitions/${id}/acknowledge`, { method: "POST", body }),
  prepareRequisition: (id: number) =>
    apiFetch<Requisition>(`/requisitions/${id}/prepare`, { method: "POST" }),
  /** The signed-in role (officer or requester) decides which side confirms. */
  confirmReceipt: (id: number) =>
    apiFetch<Requisition>(`/requisitions/${id}/confirm-receipt`, { method: "POST" }),
  previewRequisitionPdf: (id: number, signal?: AbortSignal) => apiFetchPdf(`/requisitions/${id}/pdf`, { signal }),
  exportRequisitionPdf: (id: number, revision: string) =>
    apiFetchPdf(`/requisitions/${id}/pdf`, { method: "POST", body: { revision } }),
  requisitionSignatures: () => apiFetch<RequisitionSignatureSettings>("/requisition-signatures"),
  saveRequisitionSignature: (role: "approver" | "officer", body: FormData) =>
    apiFetch<void>(`/requisition-signatures/${role}`, { method: "PUT", body }),

  /* purchase requests */
  createPurchaseRequest: (body: CreatePurchaseRequestRequest) =>
    apiFetch<PurchaseRequest>("/purchase-requests", { method: "POST", body }),
  myPurchaseRequests: (page = 1, pageSize = 50) =>
    apiFetch<PurchaseRequestPage>("/purchase-requests/mine", { query: { page, pageSize } }),
  purchaseRequests: ({ page = 1, pageSize = 50, ...filters }: OfficerPurchaseRequestQuery = {}) =>
    apiFetch<PurchaseRequestPage>("/purchase-requests", { query: { ...filters, page, pageSize } }),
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

  /* supply reviews (รีวิววัสดุ) */
  mySupplyReviews: () => apiFetch<SupplyReview[]>("/supply-reviews/mine"),
  saveSupplyReview: (materialId: number, body: SaveSupplyReviewRequest) =>
    apiFetch<SavedSupplyReview>(`/supply-reviews/materials/${materialId}/mine`, { method: "PUT", body }),
  supplyReviewSummary: () => apiFetch<SupplyReviewSummary[]>("/supply-reviews/summary"),
  supplyReviews: (materialId: number, page = 1, pageSize = 10) =>
    apiFetch<OfficerSupplyReviewPage>(`/supply-reviews/materials/${materialId}`, { query: { page, pageSize } }),

  /* courier reviews (รีวิวผู้จัดส่ง) */
  courierReview: (requisitionId: number) =>
    apiFetch<CourierReviewOfRequisition>(`/requisitions/${requisitionId}/courier-review`),
  saveCourierReview: (requisitionId: number, body: SaveSupplyReviewRequest) =>
    apiFetch<SavedCourierReview>(`/requisitions/${requisitionId}/courier-review`, { method: "PUT", body }),
  courierReviewSummary: () => apiFetch<CourierReviewSummary[]>("/courier-reviews/summary"),
  courierReviews: (courierId: number, page = 1, pageSize = 10) =>
    apiFetch<OfficerCourierReviewPage>(`/courier-reviews/couriers/${courierId}`, { query: { page, pageSize } }),
  receivedCourierReviews: (page = 1, pageSize = 10) =>
    apiFetch<ReceivedCourierReviewPage>("/courier-reviews/received", { query: { page, pageSize } }),

  /* points and rewards (แต้มสะสม) */
  myPoints: () => apiFetch<PointSummary>("/points/me"),
  myPointTransactions: (page = 1, pageSize = 10) =>
    apiFetch<PointTransactionPage>("/points/me/transactions", { query: { page, pageSize } }),
  /** Requesters get the open rewards, officers all of them. */
  rewards: () => apiFetch<Reward[]>("/rewards"),
  createReward: (body: CreateRewardRequest) => apiFetch<Reward>("/rewards", { method: "POST", body }),
  updateReward: (id: number, body: UpdateRewardRequest) => apiFetch<Reward>(`/rewards/${id}`, { method: "PUT", body }),
  redeemReward: (id: number, pointCost: number) =>
    apiFetch<Redemption>(`/rewards/${id}/redeem`, { method: "POST", body: { pointCost } }),
  myRedemptions: (page = 1, pageSize = 10) =>
    apiFetch<RedemptionPage>("/redemptions/mine", { query: { page, pageSize } }),
  redemptions: (status?: RedemptionStatus, page = 1, pageSize = 20) =>
    apiFetch<RedemptionPage>("/redemptions", { query: { status, page, pageSize } }),
  handOverRedemption: (id: number) => apiFetch<Redemption>(`/redemptions/${id}/hand-over`, { method: "POST" }),
  cancelRedemption: (id: number) => apiFetch<Redemption>(`/redemptions/${id}/cancel`, { method: "POST" }),

  /* notifications */
  notifications: () => apiFetch<NotificationList>("/notifications"),
  markNotificationRead: (id: number) =>
    apiFetch<void>(`/notifications/${id}/read`, { method: "POST" }),

  /* reports */
  monthlyReport: (year: number, month: number) =>
    apiFetch<MonthlyReport>("/reports/monthly", { query: { year, month } }),
  yearlyReport: (fiscalYear: number) =>
    apiFetch<YearlyReport>("/reports/yearly", { query: { fiscalYear } }),
  reportBreakdown: (fiscalYear: number, month?: number | null) =>
    apiFetch<ReportBreakdown>("/reports/breakdown", { query: { fiscalYear, month: month ?? undefined } }),
  requesterBreakdown: (requesterId: number, fiscalYear: number, month?: number | null) =>
    apiFetch<RequesterBreakdown>(`/reports/breakdown/requesters/${requesterId}`, {
      query: { fiscalYear, month: month ?? undefined },
    }),

  /* dashboard (หัวหน้าภาควิชา) */
  dashboard: () => apiFetch<DashboardSummary>("/dashboard"),
  setBudget: (fiscalYear: number, body: { stateBudget: number | null; revenue: number | null }) =>
    apiFetch<Budget>(`/dashboard/budget/${fiscalYear}`, { method: "PUT", body }),

  /* deliveries (UC-10, courier) */
  deliveries: (scope: DeliveryScope, page = 1, pageSize = 50) =>
    apiFetch<DeliveryJobPage>("/deliveries", { query: { scope, page, pageSize } }),
  delivery: (id: number) => apiFetch<Requisition>(`/deliveries/${id}`),
  acceptDelivery: (id: number) => apiFetch<Requisition>(`/deliveries/${id}/accept`, { method: "POST" }),
  releaseDelivery: (id: number) => apiFetch<Requisition>(`/deliveries/${id}/release`, { method: "POST" }),
  startDelivery: (id: number) => apiFetch<Requisition>(`/deliveries/${id}/start`, { method: "POST" }),
  confirmDelivery: (id: number, body: DeliverRequest) =>
    apiFetch<Requisition>(`/deliveries/${id}/deliver`, { method: "POST", body: deliverPayload(body) }),
  courierAvailability: () => apiFetch<CourierAvailability>("/couriers/me/availability"),
  setCourierAvailability: (available: boolean) =>
    apiFetch<CourierAvailability>("/couriers/me/availability", { method: "PUT", body: { available } }),
  /** `url` = DeliveryPhotoRef.url (API path); needs the token, so it is loaded as a blob. */
  deliveryPhoto: (url: string) => apiFetchBlob(url),
};
