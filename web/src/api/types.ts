import type { components } from "./schema";

type S = components["schemas"];

export type Role = S["Role"];
export type FundSource = S["FundSource"];
export type User = S["User"];
export type UserRef = S["UserRef"];
export type Category = S["Category"];
export type Room = S["Room"];
export type Material = S["Material"];
export type MaterialPage = S["MaterialPage"];
export type CreateMaterialRequest = S["CreateMaterialRequest"];
export type UpdateMaterialRequest = S["UpdateMaterialRequest"];
export type RequisitionType = S["RequisitionType"];
export type RequisitionStatus = S["RequisitionStatus"];
export type Requisition = S["Requisition"];
export type RequisitionSignatureSettings = S["RequisitionSignatureSettings"];
export type RequisitionItem = S["RequisitionItem"];
export type RequisitionSummary = S["RequisitionSummary"];
export type RequisitionSummaryPage = S["RequisitionSummaryPage"];
export type CreateRequisitionRequest = S["CreateRequisitionRequest"];
export type UpdateRequisitionLocationRequest = S["UpdateRequisitionLocationRequest"];
export type AcknowledgeRequisitionRequest = S["AcknowledgeRequisitionRequest"];
export type PurchaseRequest = S["PurchaseRequest"];
export type PurchaseRequestPage = S["PurchaseRequestPage"];
export type PurchaseRequestStatus = S["PurchaseRequestStatus"];
export type CreatePurchaseRequestRequest = S["CreatePurchaseRequestRequest"];
export type CreatePurchaseRequestItem = S["CreatePurchaseRequestItem"];
export type PurchaseRequestItem = S["PurchaseRequestItem"];
export type StockReceipt = S["StockReceipt"];
export type StockReceiptPage = S["StockReceiptPage"];
export type CreateStockReceiptRequest = S["CreateStockReceiptRequest"];
export type Notification = S["Notification"];
export type NotificationType = S["NotificationType"];
export type NotificationList = S["NotificationList"];
export type MonthlyReport = S["MonthlyReport"];
export type DashboardSummary = S["DashboardSummary"];
export type YearlyReport = S["YearlyReport"];
export type ReportBreakdown = S["ReportBreakdown"];
export type RequesterBreakdown = S["RequesterBreakdown"];
export type Budget = S["Budget"];
export type LoginResponse = S["LoginResponse"];
export type ErrorCode = S["ErrorCode"];

export type InsufficientItem = {
  materialId: number;
  materialName: string;
  requestedQty: number;
  available: number;
};

export type FieldError = { field: string; message: string };
