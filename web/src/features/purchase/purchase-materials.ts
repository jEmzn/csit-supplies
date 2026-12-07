import type { PurchaseRequest, PurchaseRequestItem } from "@/api/types";

export function purchaseMaterials(request: PurchaseRequest): PurchaseRequestItem[] {
  if (request.items?.length) return request.items;
  return [{
    materialId: request.materialId ?? null,
    materialName: request.materialName,
    spec: request.spec ?? null,
    unit: request.unit ?? null,
    quantity: request.quantity,
  }];
}
