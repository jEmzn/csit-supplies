import type { Material, Notification, PurchaseRequest, Requisition, User } from "@/api/types";

export const requester: User = { id: 1, name: "อ.สมชาย ใจดี", email: "requester1@demo.local", role: "REQUESTER", position: "อาจารย์" };
export const head: User = { id: 4, name: "ผศ.ดร.วิชัย นำทีม", email: "head@demo.local", role: "HEAD", position: "หัวหน้าภาควิชา" };
export const officer: User = { id: 3, name: "คุณมานี มีของ", email: "officer@demo.local", role: "OFFICER", position: "เจ้าหน้าที่พัสดุ" };

export function material(over: Partial<Material> = {}): Material {
  return {
    id: 1,
    code: "ST-001",
    name: "ปากกาไวท์บอร์ด สีน้ำเงิน",
    categoryId: 1,
    categoryName: "เครื่องเขียน",
    imageUrl: null,
    model: "Pilot WBMK-M",
    unit: "ด้าม",
    balance: 30,
    available: 28,
    reorderPoint: 5,
    lowStock: false,
    unitPrice: 25,
    ...over,
  };
}

export function requisition(over: Partial<Requisition> = {}): Requisition {
  return {
    id: 7,
    number: "REQ-202612-0002",
    requester: { id: 1, name: "อ.สมชาย ใจดี" },
    type: "ROOM_ACTIVITY",
    room: { id: 1, name: "SC2-201" },
    otherLocation: null,
    officialTask: null,
    location: "SC2-201",
    purpose: "ใช้ในวิชา Software Engineering",
    status: "PENDING",
    fundSource: null,
    requestedAt: "2026-12-06T09:30:00+07:00",
    acknowledgedAt: null,
    acknowledgedBy: null,
    preparedAt: null,
    preparedBy: null,
    cancelledAt: null,
    items: [
      { materialId: 1, materialCode: "ST-001", materialName: "ปากกาไวท์บอร์ด สีน้ำเงิน", model: "Pilot WBMK-M", unit: "ด้าม", requestedQty: 2, issuedQty: null },
      { materialId: 4, materialCode: "ST-004", materialName: "แปรงลบกระดานไวท์บอร์ด", model: null, unit: "อัน", requestedQty: 1, issuedQty: null },
    ],
    ...over,
  };
}

export function purchaseRequest(over: Partial<PurchaseRequest> = {}): PurchaseRequest {
  return {
    id: 2,
    requester: { id: 1, name: "อ.สมชาย ใจดี" },
    materialId: 3,
    materialName: "กระดาษ A4 80 แกรม",
    spec: null,
    unit: "รีม",
    quantity: 20,
    reason: "กระดาษหมด ต้องใช้พิมพ์ข้อสอบ",
    neededDate: "2026-12-15",
    requisitionType: "ROOM_ACTIVITY",
    room: { id: 1, name: "SC2-201" },
    otherLocation: null,
    officialTask: null,
    location: "SC2-201",
    requisition: null,
    status: "PENDING",
    createdAt: "2026-12-01T10:00:00+07:00",
    completedAt: null,
    completedBy: null,
    ...over,
  };
}

export function notification(over: Partial<Notification> = {}): Notification {
  return {
    id: 31,
    type: "NEW_REQUISITION",
    message: "ใบเบิกวัสดุใหม่ REQ-202612-0002 จาก อ.สมชาย ใจดี: ปากกาไวท์บอร์ด สีน้ำเงิน 2 ด้าม",
    refType: "REQUISITION",
    refId: 7,
    isRead: false,
    createdAt: new Date().toISOString(),
    ...over,
  };
}
