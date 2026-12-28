# 03: API Contract

> **ต้นฉบับคือ [openapi.yaml](openapi.yaml)** ไฟล์นี้เป็นคำอธิบายแบบอ่านง่าย ถ้าเนื้อหาไม่ตรงกันให้ยึด yaml
> ดูแบบสวย ๆ ได้โดยเปิด yaml ใน https://editor.swagger.io (วางเนื้อหาไฟล์ลงไป) หรือใช้ extension "OpenAPI (Swagger) Editor" ใน VS Code

## 1. กติกากลาง

| เรื่อง | กติกา |
|---|---|
| Base URL | ตอนรันจริง `http://localhost:3000/api/v1` · ตอนใช้ mock `http://localhost:4010` (FE ตั้งผ่าน env `NEXT_PUBLIC_API_BASE_URL`) |
| รูปแบบข้อมูล | JSON (`Content-Type: application/json`) ยกเว้น endpoint ที่รับไฟล์ใช้ `multipart/form-data` (รูปวัสดุ, ลายเซ็น, รูปหลักฐานการจัดส่ง), ชื่อ field เป็น **camelCase** |
| Auth | `Authorization: Bearer <token>` ทุก endpoint ยกเว้น `POST /auth/login` และ `GET /materials/{id}/image` · token เป็น JWT อายุ 8 ชม. payload `{ sub: userId, role }` |
| วันเวลา | ISO-8601 มี timezone (`2026-12-06T09:30:00+07:00`) · วันที่อย่างเดียว `YYYY-MM-DD` · ปีใน API เป็น ค.ศ. เสมอ |
| ID | integer |
| Enum | ตัวพิมพ์ใหญ่ภาษาอังกฤษ (ดู [01-domain.md](01-domain.md#2-enum-ค่าที่ส่งใน-api--ข้อความที่แสดงบน-ui)) |
| Field ว่าง | ส่ง `null` (ห้ามตัด field ทิ้ง ห้ามส่ง `""` แทน null) |
| Pagination | query `?page=1&pageSize=20` → response `{ items, total, page, pageSize }` (ใช้กับ list ของ materials, requisitions, purchase-requests, stock-receipts, deliveries) |
| Action ที่เปลี่ยนสถานะ | ใช้ `POST /resource/{id}/<action>` (cancel, acknowledge, prepare, accept, release, start, deliver) ตอบกลับเป็น resource ตัวเต็มที่อัปเดตแล้ว |
| Error | รูปแบบเดียวทั้งระบบ (ด้านล่าง) · `message` เป็นภาษาไทยที่ FE แสดงผู้ใช้ได้ทันที |
| CORS | BE อนุญาต origin ตาม env `CORS_ORIGIN` (ค่าเริ่มต้น `http://localhost:5173`) |

### รูปแบบ Error
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "ข้อมูลไม่ถูกต้อง",
    "details": [ { "field": "otherLocation", "message": "กรุณาเลือกสถานที่หรือระบุสถานที่จัดกิจกรรม" } ]
  }
}
```

| HTTP | `code` | ใช้เมื่อ | FE ทำอะไร |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | ข้อมูลผิดรูปแบบ / ขาด field บังคับ | แสดง `details[].message` ใต้ field ที่ตรงกับ `details[].field` |
| 401 | `INVALID_CREDENTIALS` | login ผิด | แสดงข้อความใต้ฟอร์ม login |
| 401 | `UNAUTHORIZED` | ไม่มี token / token หมดอายุ | ลบ token แล้วไป `/login` |
| 403 | `FORBIDDEN` | role ไม่มีสิทธิ์ | redirect ไปหน้าแรกของ role ตัวเอง |
| 404 | `NOT_FOUND` | ไม่พบ หรือเป็นข้อมูลของคนอื่น | แสดงหน้า "ไม่พบข้อมูล" |
| 409 | `INSUFFICIENT_AVAILABLE` | ส่งใบเบิก หรือปิดคำขอจัดซื้อ (`DONE`) แต่ยอดที่เบิกได้ไม่พอ | ไฮไลต์รายการใน `error.items` (มี `available` ล่าสุด) |
| 409 | `INVALID_STATUS_TRANSITION` | สถานะปัจจุบันทำ action นี้ไม่ได้ (เช่น ยกเลิกใบที่รับทราบแล้ว, รับทราบซ้ำ, คำขอ DONE อยู่แล้ว) | แสดง message แล้วโหลดข้อมูลใหม่ |
| 500 | `INTERNAL_ERROR` | BE พัง | toast "เกิดข้อผิดพลาด กรุณาลองใหม่" |

## 2. รายการ Endpoint

| Method | Path | Role | Flow | ใช้ทำอะไร |
|---|---|---|---|---|
| POST | `/auth/login` | – | ส่วนกลาง | เข้าสู่ระบบ → `{ token, user }` |
| GET | `/auth/me` | ทุก role | ส่วนกลาง | เช็ค token ตอนเปิดเว็บ → `User` |
| GET | `/categories` | ทุก role | F1, F2, F6 | หมวดหมู่วัสดุ |
| GET | `/rooms` | ทุก role | F1 | รายการห้อง |
| GET | `/materials?q&categoryId&sort&page&pageSize` | ทุก role | F1, F2, F4, F6 | ค้นหาวัสดุ + `balance` + `available` |
| POST | `/materials` | OFFICER | F6 | เพิ่มวัสดุ + ยอดตั้งต้น + รูป (multipart) |
| PATCH | `/materials/{id}` | OFFICER | F6 | แก้ไขวัสดุ ยอดตั้งต้น หรือรูป (multipart) |
| DELETE | `/materials/{id}` | OFFICER | F6 | นำวัสดุออกจากคลัง ประวัติเดิมยังอยู่ (204) |
| GET | `/materials/{id}/image` | – (สาธารณะ) | F1, F6 | รูปวัสดุที่อัปโหลด (webp) |
| POST | `/requisitions` | REQUESTER | F1 | ส่งใบเบิก |
| GET | `/requisitions/mine` | REQUESTER | F4, F5 | ใบเบิกของฉัน |
| GET | `/requisitions?month&requester&location&number&status&awaitingReceipt` | OFFICER | F4 | รายการใบเบิกทั้งหมด (`awaitingReceipt=true` = ใบมารับเองที่ยังยืนยันการรับไม่ครบ) |
| GET | `/requisitions/{id}` | OFFICER / เจ้าของ | F1, F4, F5 | รายละเอียดใบเบิก |
| PATCH | `/requisitions/{id}/location` | OFFICER | F4 | แก้สถานที่ใช้งาน (เฉพาะ `ROOM_ACTIVITY` ใบราชการตอบ 400) |
| POST | `/requisitions/{id}/cancel` | REQUESTER (เจ้าของ) | F5 | ยกเลิก (`PENDING → CANCELLED`) |
| POST | `/requisitions/{id}/acknowledge` | OFFICER | F4 | รับทราบ + จ่ายจริง + แหล่งเงิน (`fundSource` บังคับ) (`PENDING → ACKNOWLEDGED`) |
| POST | `/requisitions/{id}/prepare` | OFFICER | F4 | จัดเตรียมเสร็จสิ้น (`ACKNOWLEDGED → PREPARED`) |
| POST | `/requisitions/{id}/confirm-receipt` | OFFICER / REQUESTER (เจ้าของ) | F4 | ยืนยันการรับวัสดุแบบมารับเอง ครบ 2 ฝ่ายแล้ว `PREPARED → RECEIVED` |
| GET, POST | `/requisitions/{id}/pdf` | OFFICER | PDF | ดูตัวอย่าง (GET) และบันทึก (POST) ใบเบิก PDF ตั้งแต่ `PREPARED` ขึ้นไป |
| GET | `/requisition-signatures` | OFFICER | PDF | ลายเซ็นที่ตั้งไว้ |
| PUT | `/requisition-signatures/approver` | OFFICER | PDF | ชื่อและลายเซ็นผู้อนุมัติ (multipart) |
| PUT | `/requisition-signatures/officer` | OFFICER | PDF | ลายเซ็นของเจ้าหน้าที่ที่ login อยู่ (multipart) |
| POST | `/purchase-requests` | REQUESTER | F2 | ส่งคำขอจัดซื้อ |
| GET | `/purchase-requests/mine` | REQUESTER | F2 | ติดตามสถานะคำขอของฉัน |
| GET | `/purchase-requests?month&requester&location&material&status` | OFFICER | F2 | รายการคำขอทั้งหมด |
| GET | `/purchase-requests/{id}` | OFFICER / เจ้าของ | F2 | รายละเอียดคำขอ |
| PATCH | `/purchase-requests/{id}/status` | OFFICER | F2 | `PENDING → IN_PROGRESS → DONE` |
| POST | `/purchase-requests/{id}/cancel` | REQUESTER (เจ้าของ) | F2 | ยกเลิกคำขอที่ยังเป็น `PENDING` (BR-16) |
| POST | `/stock-receipts` | OFFICER | F6 | บันทึกรับเข้า |
| GET | `/stock-receipts?materialId` | OFFICER | F6 | ประวัติรับเข้า |
| GET | `/notifications?unread` | ทุก role | ทุก flow | แจ้งเตือน + `unreadCount` |
| POST | `/notifications/{id}/read` | เจ้าของ | ทุก flow | อ่านแล้ว (204) |
| GET | `/reports/monthly?year&month` | OFFICER, HEAD | F3 | รายงานรายเดือน |
| GET | `/reports/yearly` | OFFICER, HEAD | – | รายงานรายปีงบประมาณ |
| GET | `/reports/breakdown` และ `/reports/breakdown/requesters/{requesterId}` | OFFICER, HEAD | – | มูลค่าการเบิกแยกตามผู้เบิก หมวดหมู่ สถานที่ และแหล่งเงิน |
| GET | `/dashboard` | HEAD | – | ภาพรวมของหัวหน้าภาควิชา |
| PUT | `/dashboard/budget/{fiscalYear}` | HEAD | – | ตั้งงบประมาณแยก 2 แหล่งเงิน (`null` = ยังไม่ทราบ) |
| GET | `/deliveries?scope=queue\|mine\|history` | COURIER | UC-10 | คิวงานจัดส่ง / งานของฉัน / ประวัติ |
| GET | `/deliveries/{id}` | COURIER | UC-10 | รายละเอียดงาน (งานในคิว หรือของตัวเอง) |
| POST | `/deliveries/{id}/accept` | COURIER | UC-10 | รับงาน (`PREPARED → ASSIGNED`) |
| POST | `/deliveries/{id}/release` | COURIER (ผู้รับงาน) | UC-10 | คืนงาน (`ASSIGNED → PREPARED`) |
| POST | `/deliveries/{id}/start` | COURIER (ผู้รับงาน) | UC-10 | เริ่มจัดส่ง (`ASSIGNED → OUT_FOR_DELIVERY`) ได้เมื่อถึงวันที่ต้องการ |
| POST | `/deliveries/{id}/deliver` | COURIER (ผู้รับงาน) | UC-10 | multipart (`note`, `photos`): ยืนยันการจัดส่ง (`OUT_FOR_DELIVERY → DELIVERED`) · ใบ `DROP_OFF` ต้องแนบรูป 1 รูปพอดี ใบ `HAND_OVER` ห้ามแนบรูป ผิดกติกาตอบ 400 `photos` |
| GET / PUT | `/couriers/me/availability` | COURIER | UC-10 | อ่าน / ตั้งสถานะพร้อมรับงานของตัวเอง `{ "available": true }` (ไม่พร้อม = `accept` ตอบ 409) |
| GET | `/couriers/availability` | REQUESTER | UC-03 | จำนวนผู้จัดส่งที่พร้อมรับงาน `{ "availableCount": 1, "totalCount": 2 }` (หน้าเว็บยังไม่ได้เรียกใช้) |
| GET | `/requisitions/{id}/delivery-photos/{photoId}` | เจ้าของ / OFFICER / ผู้จัดส่งของงาน | UC-03, UC-10 | รูปหลักฐาน (ต้องมี token) |
| GET | `/supply-reviews/mine` | REQUESTER | รีวิววัสดุ | รีวิวทั้งหมดของฉัน |
| PUT | `/supply-reviews/materials/{materialId}/mine` | REQUESTER | รีวิววัสดุ | ส่งหรือแก้รีวิวของฉัน `{ "rating": 4, "comment": "…" }` |
| GET | `/supply-reviews/summary` | OFFICER | รีวิววัสดุ | ดาวเฉลี่ยและจำนวนรีวิวของวัสดุที่มีรีวิว |
| GET | `/supply-reviews/materials/{materialId}?page&pageSize` | OFFICER | รีวิววัสดุ | รีวิวของวัสดุ พร้อมชื่อผู้รีวิว |
| GET | `/requisitions/{id}/courier-review` | REQUESTER (เจ้าของ) / OFFICER | รีวิวผู้จัดส่ง | รีวิวของใบนี้ `{ "review": … หรือ null }` |
| PUT | `/requisitions/{id}/courier-review` | REQUESTER (เจ้าของ) | รีวิวผู้จัดส่ง | ส่งหรือแก้รีวิว `{ "rating": 4, "comment": "…" }` ใบต้องเป็น `DELIVERED` |
| GET | `/courier-reviews/summary` | OFFICER | รีวิวผู้จัดส่ง | ดาวเฉลี่ยและจำนวนรีวิวของผู้จัดส่งที่มีรีวิว |
| GET | `/courier-reviews/couriers/{courierId}?page&pageSize` | OFFICER | รีวิวผู้จัดส่ง | รีวิวของผู้จัดส่ง พร้อมชื่อผู้รีวิวและเลขใบเบิก |
| GET | `/courier-reviews/received?page&pageSize` | COURIER | รีวิวผู้จัดส่ง | ดาวเฉลี่ย ดาว และความเห็นที่ตนได้รับ ไม่มีชื่อ เลขใบเบิก และวันที่ |
| GET | `/points/me` | REQUESTER | แต้มสะสม | แต้มคงเหลือ กติกา และจำนวนครั้งที่ได้แต้มวันนี้กับเดือนนี้ |
| GET | `/points/me/transactions?page&pageSize` | REQUESTER | แต้มสะสม | ประวัติแต้มของฉัน (ใหม่ → เก่า) |
| GET | `/rewards` | REQUESTER / OFFICER | แต้มสะสม | ของขวัญ (ผู้เบิกเห็นเฉพาะที่เปิดให้แลก รวมที่หมด) |
| POST | `/rewards` | OFFICER | แต้มสะสม | เพิ่มของขวัญ |
| PUT | `/rewards/{id}` | OFFICER | แต้มสะสม | แก้ เปิด หรือปิดของขวัญ |
| POST | `/rewards/{id}/redeem` | REQUESTER | แต้มสะสม | แลก 1 ชิ้น `{ "pointCost": 20 }` |
| GET | `/redemptions/mine?page&pageSize` | REQUESTER | แต้มสะสม | การแลกของฉัน |
| GET | `/redemptions?status&page&pageSize` | OFFICER | แต้มสะสม | การแลกทั้งหมด (`PENDING` เรียงเก่า → ใหม่) |
| POST | `/redemptions/{id}/hand-over` | OFFICER | แต้มสะสม | มอบแล้ว `PENDING → HANDED_OVER` |
| POST | `/redemptions/{id}/cancel` | OFFICER / REQUESTER (เจ้าของ) | แต้มสะสม | `PENDING → CANCELLED` คืนแต้มและของ |

`POST /requisitions` รับ `fulfillmentMethod` (default `PICKUP`) + `delivery` และ `GET /requisitions?status=PREPARED` รวมสถานะจัดส่งและ `RECEIVED` ด้วย — schema เต็มอยู่ใน `openapi.yaml`
รายละเอียดการตัดสินใจและทางเลือก: `docs/diagrams/usecase(Delivery)/delivery-implementation.md`

## 3. รายละเอียด Endpoint สำคัญ

### `GET /materials`
```
GET /materials?q=ปากกา&categoryId=1&sort=frequency&page=1&pageSize=20
```
```json
{
  "items": [
    {
      "id": 1, "code": "ST-001", "name": "ปากกาไวท์บอร์ด สีน้ำเงิน",
      "categoryId": 1, "categoryName": "เครื่องเขียน",
      "imageUrl": "http://localhost:3000/static/materials/ST-001.jpg",
      "model": "Pilot WBMK-M", "unit": "ด้าม",
      "balance": 30, "available": 28
    }
  ],
  "total": 1, "page": 1, "pageSize": 20
}
```
- `q` ค้นจากชื่อหรือรหัสแบบ contains ไม่สนตัวพิมพ์เล็ก/ใหญ่ · ไม่ส่ง `q` = ทั้งหมด
- วัสดุที่ `available = 0` **ต้องส่งมาด้วย** (FE แสดงป้าย "หมด")

### `POST /requisitions`
ส่งแบบ `multipart/form-data` โดยใส่ข้อมูลใบเบิกเป็นข้อความ JSON ในฟิลด์ `requisition` และแนบไฟล์ลายเซ็นผู้เบิก PNG หรือ JPEG ขนาดไม่เกิน 2 MB ในฟิลด์ `signature`

ตัวอย่างข้อมูลในฟิลด์ `requisition`:
```jsonc
// ใช้ในห้อง: เลือกห้องจากรายการ
{ "type": "ROOM_ACTIVITY", "roomId": 1, "otherLocation": null,
  "purpose": "ใช้ในวิชา Software Engineering",
  "items": [ { "materialId": 1, "requestedQty": 2 }, { "materialId": 4, "requestedQty": 1 } ] }

// ใช้ในกิจกรรม: สถานที่อื่น
{ "type": "ROOM_ACTIVITY", "roomId": null, "otherLocation": "ลานกิจกรรมหน้าคณะวิทยาศาสตร์ (งานวันวิทยาศาสตร์)",
  "purpose": null, "items": [ { "materialId": 14, "requestedQty": 5 } ] }

// ใช้ในราชการ
{ "type": "OFFICIAL", "roomId": null, "otherLocation": null,
  "purpose": null, "items": [ { "materialId": 5, "requestedQty": 10 } ] }
```
ถ้าให้จัดส่ง ให้เพิ่มสองช่องนี้ใน JSON ของฟิลด์ `requisition` แบบใดก็ได้ข้างบน (ไม่ส่ง = `PICKUP` มารับเอง):
```jsonc
"fulfillmentMethod": "DELIVERY",
"delivery": { "roomId": 1, "otherLocation": null, "date": "2026-12-28", "slot": "MORNING",
              "handoverMethod": "DROP_OFF", "note": "วางไว้บนโต๊ะหน้าห้อง" }
```
BE validate ตามลำดับ (ข้อไหนไม่ผ่านให้หยุดแล้วตอบทันที):
1. รูปแบบข้อมูล: ต้องแนบไฟล์ลายเซ็นที่เปิดได้, `type` อยู่ใน enum, `items` ≥ 1, `requestedQty` เป็นจำนวนเต็ม ≥ 1, `materialId` ไม่ซ้ำและมีอยู่จริง, `roomId` (ถ้ามี) มีอยู่จริง → ไม่ผ่านตอบ 400
2. BR-3: `ROOM_ACTIVITY` ต้องมี `roomId` หรือ `otherLocation` (ไม่ว่าง) · `OFFICIAL` ไม่ต้องระบุอะไรเพิ่ม → ไม่ผ่านตอบ 400 · field ที่ไม่เกี่ยวกับ type ให้บันทึกเป็น null · `DELIVERY` ต้องมีสถานที่จัดส่ง วันที่ที่ไม่ใช่อดีต ช่วงเวลา และวิธีส่งมอบ ไม่ครบตอบ 400 ที่ `delivery.*`
3. ใน DB transaction: คำนวณ `available` ของแต่ละรายการ ถ้ามีรายการที่ `requestedQty > available` ตอบ 409 พร้อม **ทุกรายการ** ที่ไม่พอ
4. ออกเลข `REQ-YYYYMM-NNNN` → บันทึกใบเบิกพร้อมลายเซ็น (status `PENDING`) → สร้าง Notification ให้ OFFICER ทุกคน → commit

Response 201: `Requisition` ตัวเต็ม · 409:
```json
{
  "error": {
    "code": "INSUFFICIENT_AVAILABLE",
    "message": "มีวัสดุบางรายการที่ยอดที่เบิกได้ไม่พอ กรุณาปรับจำนวน",
    "items": [ { "materialId": 12, "materialName": "แฟลชไดรฟ์", "requestedQty": 1, "available": 0 } ]
  }
}
```

### `Requisition` (response)
```json
{
  "id": 7, "number": "REQ-202612-0002",
  "requester": { "id": 1, "name": "อ.สมชาย ใจดี" },
  "type": "ROOM_ACTIVITY",
  "room": { "id": 1, "name": "SC2-201" }, "otherLocation": null, "officialTask": null,
  "location": "SC2-201",
  "purpose": "ใช้ในวิชา Software Engineering",
  "status": "ACKNOWLEDGED",
  "requestedAt": "2026-12-06T09:30:00+07:00",
  "acknowledgedAt": "2026-12-06T09:45:00+07:00", "acknowledgedBy": { "id": 3, "name": "คุณมานี มีของ" },
  "preparedAt": null, "preparedBy": null, "cancelledAt": null,
  "fulfillmentMethod": "PICKUP", "delivery": null,
  "items": [
    { "materialId": 1, "materialCode": "ST-001", "materialName": "ปากกาไวท์บอร์ด สีน้ำเงิน",
      "model": "Pilot WBMK-M", "unit": "ด้าม", "requestedQty": 2, "issuedQty": 2 }
  ]
}
```
- `location` = ข้อความแสดงผลที่ BE สร้างให้ (ชื่อห้อง / สถานที่อื่น / `""` ถ้าเป็นราชการ) FE ใช้แสดงในตารางได้เลย
- `issuedQty: null` = ยังไม่รับทราบ
- `delivery` มีค่าเมื่อ `fulfillmentMethod = DELIVERY`: สถานที่ วันที่ ช่วงเวลา วิธีส่งมอบ หมายเหตุ ผู้จัดส่ง เวลาแต่ละขั้น และรูปหลักฐาน

### `POST /requisitions/{id}/acknowledge`
```json
{ "fundSource": "STATE_BUDGET", "items": [ { "materialId": 1, "issuedQty": 2 }, { "materialId": 4, "issuedQty": 1 } ] }
```
BE:
1. ใบต้องเป็น `PENDING` ไม่งั้นตอบ 409 `INVALID_STATUS_TRANSITION` (เช่น ผู้เบิกยกเลิกไปแล้ว หรือเจ้าหน้าที่อีกคนรับทราบไปแล้ว)
2. `items` ต้องมี materialId **ครบทุกรายการในใบ ไม่ขาดไม่เกิน** และ `0 ≤ issuedQty ≤ requestedQty` ไม่งั้นตอบ 400
3. ใน transaction: บันทึก `issuedQty` ของแต่ละรายการ, `acknowledgedAt = now`, `acknowledgedBy`, `status = ACKNOWLEDGED` → สร้าง Notification `REQUISITION_ACKNOWLEDGED` ให้ผู้เบิก
4. ตอบ 200 `Requisition` ที่อัปเดตแล้ว

> ไม่ต้องเช็คยอดคงเหลือติดลบแยก เพราะยอดถูกจองไว้ตั้งแต่ตอนส่งใบเบิกแล้ว (`issuedQty ≤ requestedQty ≤ ยอดที่จองไว้`)
>
> หน้าเว็บตอนนี้ส่ง `issuedQty = requestedQty` ทุกรายการ เพราะไม่มีช่องให้เจ้าหน้าที่แก้จำนวน แต่ API ยังรับค่าที่น้อยกว่าได้

### `POST /requisitions/{id}/prepare` และ `POST /requisitions/{id}/cancel`
ไม่มี body
- `prepare`: OFFICER, ใบต้องเป็น `ACKNOWLEDGED` → `PREPARED`, `preparedAt`, `preparedBy` → แจ้งผู้เบิก (`REQUISITION_PREPARED`) · ใบที่ให้จัดส่งแจ้งผู้จัดส่งทุกคนด้วย (`NEW_DELIVERY_JOB`)
- `cancel`: REQUESTER เจ้าของใบ (ใบคนอื่นตอบ 404), ใบต้องเป็น `PENDING` → `CANCELLED`, `cancelledAt` → แจ้งเจ้าหน้าที่ทุกคน (`REQUISITION_CANCELLED`)
- สถานะไม่ตรงตอบ 409 `INVALID_STATUS_TRANSITION` พร้อม message ภาษาไทยที่บอกเหตุผล

### `POST /requisitions/{id}/confirm-receipt`
ไม่มี body · ระบบรู้ฝ่ายจาก role · ใบต้องเป็น `PICKUP` และ `PREPARED`
- ฝ่ายแรก: บันทึกเวลา (`receipt.officerConfirmedAt` หรือ `receipt.requesterConfirmedAt`) สถานะยังเป็น `PREPARED` แล้วแจ้งอีกฝ่าย
- ฝ่ายที่สอง: `PREPARED → RECEIVED`, `receipt.receivedAt` แล้วแจ้งผู้เบิก `SUPPLY_REVIEW_REMINDER` ถ้ามีวัสดุที่ยังไม่เคยรีวิว
- ฝ่ายที่สอง: คิดแต้มมารับเองใน transaction เดียวกัน ผลอยู่ใน `receipt.pointsResult` (`AWARDED`, `DAILY_CAP`, `MONTHLY_CAP`, `NOTHING_ISSUED`, `BEFORE_START`; `null` = ยังไม่ครบ หรือรับครบก่อนมีระบบแต้ม)
- ใบของคนอื่น (ผู้เบิก) ตอบ 404 · กดซ้ำ ใบที่ให้จัดส่ง หรือสถานะไม่ตรง ตอบ 409 `INVALID_STATUS_TRANSITION`

### `PUT /requisitions/{id}/courier-review`

คำตอบมี `isNew` และ `pointsEarned`: 5 เมื่อเป็นรีวิวใหม่และเดือนนี้ยังได้แต้มไม่ครบ 4 ครั้ง นอกนั้น 0

### `PUT /supply-reviews/materials/{materialId}/mine`
`rating` จำนวนเต็ม 1–5 (บังคับ), `comment` ไม่เกิน 500 ตัวอักษร (ไม่บังคับ) · ไม่มีวัสดุนี้ตอบ 404 · ยังไม่เคยได้รับวัสดุนี้ตอบ 409 `INVALID_STATUS_TRANSITION`
คำตอบมี `pointsEarned`: 5 เมื่อเป็นรีวิวแรกของวัสดุนี้ การแก้ไขได้ 0

### `POST /rewards/{id}/redeem` และ `PUT /rewards/{id}`
- แลก: ส่ง `pointCost` ที่ผู้เบิกเห็น · แต้มไม่พอ ของหมด ปิดแล้ว หรือแต้มที่ใช้เปลี่ยนไป ตอบ 409 `INVALID_STATUS_TRANSITION` พร้อมข้อความบอกเหตุผล
- แก้ของขวัญ: ส่งทั้งฟอร์มพร้อม `isActive` และ `previous` (ข้อมูลทุกช่องที่เห็นก่อนแก้) · ถ้าไม่ตรงกับปัจจุบันเพราะมีคนแลกหรือเจ้าหน้าที่คนอื่นแก้ ตอบ 409 เพื่อไม่ให้เขียนทับ
- มอบหรือยกเลิกรายการที่จบแล้วตอบ 409 · รายการของคนอื่น (ผู้เบิก) ตอบ 404

### `POST /purchase-requests`
```json
{ "materialId": 3, "quantity": 10, "reason": "ใช้ในงานสัมมนาปลายภาค", "neededDate": "2026-12-28",
  "requisitionType": "ROOM_ACTIVITY", "roomId": 1, "otherLocation": null }
```
หรือ (วัสดุที่ไม่มีในระบบ และมีหลายวัสดุในคำขอเดียว)
```json
{ "materialName": "ปากกาเลเซอร์พรีเซนต์", "spec": "แบบชาร์จ USB-C", "unit": "อัน",
  "quantity": 2, "reason": "ใช้สอนในห้องบรรยาย", "neededDate": "2027-01-05",
  "requisitionType": "OFFICIAL",
  "additionalItems": [ { "materialId": 3, "quantity": 10 } ] }
```
- `requisitionType` + `roomId` / `otherLocation` ใช้กฎเดียวกับใบเบิก (BR-3) และใช้สร้างใบเบิกให้เมื่อคำขอเสร็จสิ้น
- `additionalItems` คือวัสดุรายการที่ 2 เป็นต้นไป ใช้เหตุผลและวันที่เดียวกัน (รวมทั้งคำขอไม่เกิน 50 รายการ)
- ต้องมี `materialId` **หรือ** `materialName` (ถ้ามาทั้งคู่ให้ยึด `materialId`) · `neededDate` ต้องไม่เป็นวันในอดีต (เทียบตามเวลาไทย)
- ถ้าส่ง `materialId` BE เติม `materialName` และ `unit` จากข้อมูลวัสดุ
- วัสดุที่มีในระบบต้องขอจำนวนมากกว่า `available` (รวมจำนวนของวัสดุเดียวกันทุกรายการ) ถ้าไม่เกินตอบ 400 `VALIDATION_ERROR` ที่ `quantity` / `additionalItems[i].quantity` (BR-15)
- Response 201: `PurchaseRequest` (`status: "PENDING"`)

### `PATCH /purchase-requests/{id}/status`
ส่ง `{ "status": "IN_PROGRESS" }` ก่อน แล้วจึงส่ง `{ "status": "DONE" }` → 200 `PurchaseRequest`
- `IN_PROGRESS`: บันทึก `startedAt`, `startedBy` · ไม่แจ้งเตือนผู้เบิก
- `DONE`: บันทึก `completedAt`, `completedBy` แล้วแจ้งผู้เบิก (`PURCHASE_REQUEST_DONE`) · **ไม่บันทึกรับเข้าให้** เจ้าหน้าที่ต้องรับเข้าก่อน
- ถ้าคำขอมี `requisitionType` และมีวัสดุในระบบ `DONE` จะสร้างใบเบิก `PENDING` ในชื่อผู้เบิกใน transaction เดียวกัน แล้วแจ้ง `REQUISITION_AUTO_CREATED` (ผู้เบิก) และ `NEW_REQUISITION` (เจ้าหน้าที่) · ถ้ายอดที่เบิกได้ไม่พอตอบ 409 `INSUFFICIENT_AVAILABLE` และสถานะยังเป็น `IN_PROGRESS`
- ข้ามขั้น กดซ้ำ หรือคำขอถูกยกเลิกแล้ว ตอบ 409 `INVALID_STATUS_TRANSITION`

### `POST /purchase-requests/{id}/cancel`
ไม่มี body · REQUESTER เจ้าของคำขอ (ของคนอื่นตอบ 404) · ต้องเป็น `PENDING` → 200 `PurchaseRequest` (`status: "CANCELLED"`, `cancelledAt` มีค่า) · สถานะอื่นตอบ 409 `INVALID_STATUS_TRANSITION` · ไม่แจ้งเตือนใคร (BR-16)

### `POST /stock-receipts`
```json
{ "materialId": 3, "quantity": 50, "receivedAt": null, "note": "จัดซื้อตามคำขอของ อ.สมชาย" }
```
- `receivedAt: null` = ใช้เวลาปัจจุบัน · ห้ามเป็นอนาคต · `quantity` ≥ 1
- Response 201: `StockReceipt` (`id`, `materialId`, `materialCode`, `materialName`, `unit`, `quantity`, `receivedAt`, `note`, `recordedBy`)
- หลังบันทึก `balance` และ `available` ของวัสดุนั้นเพิ่มขึ้นทันที

### `GET /notifications`
```json
{
  "items": [
    { "id": 31, "type": "NEW_REQUISITION",
      "message": "ใบเบิกวัสดุใหม่ REQ-202612-0002 จาก อ.สมชาย ใจดี: ปากกาไวท์บอร์ด สีน้ำเงิน 2 ด้าม, แปรงลบกระดานไวท์บอร์ด 1 อัน",
      "refType": "REQUISITION", "refId": 7, "isRead": false, "createdAt": "2026-12-06T09:30:00+07:00" }
  ],
  "unreadCount": 1
}
```
รูปแบบข้อความที่ BE สร้าง:

| type | message |
|---|---|
| `NEW_REQUISITION` | `ใบเบิกวัสดุใหม่ {number} จาก {ชื่อผู้เบิก}: {ชื่อวัสดุ} {จำนวน} {หน่วย}, ...` (ตาม FR-12) |
| `REQUISITION_CANCELLED` | `{ชื่อผู้เบิก} ยกเลิกใบเบิกวัสดุ {number}` |
| `REQUISITION_ACKNOWLEDGED` | `เจ้าหน้าที่พัสดุรับทราบใบเบิก {number} แล้ว กำลังจัดเตรียมวัสดุ` |
| `REQUISITION_PREPARED` | มารับเอง: `ใบเบิกวัสดุ {number} จัดเตรียมเสร็จสิ้น สามารถมารับวัสดุได้`<br>ให้จัดส่ง: `ใบเบิกวัสดุ {number} จัดเตรียมเสร็จสิ้น รอผู้จัดส่งวัสดุนำไปส่ง` |
| `NEW_PURCHASE_REQUEST` | `คำขอจัดซื้อเพิ่มใหม่จาก {ชื่อผู้เบิก}: {ชื่อวัสดุ} {จำนวน} {หน่วย}` ถ้ามีหลายวัสดุต่อท้ายว่า `และอีก N รายการ` |
| `PURCHASE_REQUEST_DONE` | `คำขอจัดซื้อเพิ่ม {ชื่อวัสดุ} {จำนวน} {หน่วย} ดำเนินการเสร็จสิ้นแล้ว` (มี `และอีก N รายการ` แบบเดียวกัน) |
| `REQUISITION_AUTO_CREATED` | `ระบบสร้างใบเบิกวัสดุ {number} ให้แล้วจากคำขอจัดซื้อเพิ่ม PR-{NNNN} รอเจ้าหน้าที่พัสดุรับทราบ` |
| `NEW_DELIVERY_JOB` | `งานจัดส่งใหม่ {number}: ส่งที่ {สถานที่จัดส่ง} วันที่ {25 ธ.ค. 2569}` |
| `DELIVERY_STARTED` | `{ชื่อผู้จัดส่ง} เริ่มจัดส่งวัสดุตามใบเบิก {number} แล้ว` |
| `DELIVERED` | วางไว้: `ใบเบิกวัสดุ {number} จัดส่งแล้ว (วางไว้ ณ จุดที่ระบุ ดูรูปหลักฐานได้ในใบเบิก)`<br>ส่งถึงมือ: `ใบเบิกวัสดุ {number} จัดส่งถึงมือแล้ว` |
| `RECEIPT_CONFIRMED_BY_OFFICER` | `เจ้าหน้าที่พัสดุยืนยันว่าคุณมารับวัสดุตามใบเบิก {number} แล้ว กรุณากดยืนยันการรับวัสดุ` |
| `RECEIPT_CONFIRMED_BY_REQUESTER` | `{ชื่อผู้เบิก} ยืนยันว่ารับวัสดุตามใบเบิก {number} แล้ว กรุณากดยืนยันว่าผู้เบิกมารับแล้ว` |
| `SUPPLY_REVIEW_REMINDER` | `ได้รับวัสดุตามใบเบิก {number} แล้ว รีวิววัสดุที่ยังไม่เคยรีวิวได้ {N} รายการ` |
| `SUPPLY_REVIEW_REMINDER` (ใบที่จัดส่ง) | `จัดส่งวัสดุตามใบเบิก {number} แล้ว รีวิวผู้จัดส่งได้` ต่อด้วย ` และรีวิววัสดุที่ยังไม่เคยรีวิวได้ {N} รายการ` ถ้ามี |
| `PICKUP_POINTS` | `ได้รับ 10 แต้มจากการมารับวัสดุตามใบเบิก {number}` หรือ `ใบเบิก {number} ไม่ได้แต้มเพิ่ม เพราะ{เหตุผล}` |
| `NEW_REDEMPTION` | `{ชื่อผู้เบิก} แลกของขวัญ {ชื่อของขวัญ} รอมารับ` |
| `REDEMPTION_HANDED_OVER` | `ได้รับของขวัญ {ชื่อของขวัญ} แล้ว` |
| `REDEMPTION_CANCELLED` | `เจ้าหน้าที่พัสดุยกเลิกการแลก {ชื่อของขวัญ} คืน {N} แต้มให้แล้ว` |

### `GET /reports/monthly?year=2026&month=11`
```json
{
  "year": 2026, "month": 11,
  "purchaseRequestCount": 1,
  "summary": [
    { "materialId": 1, "materialCode": "ST-001", "materialName": "ปากกาไวท์บอร์ด สีน้ำเงิน", "unit": "ด้าม",
      "carriedOver": 36, "received": 0, "issued": 6, "closing": 30, "requested": 6 }
  ],
  "requisitions": [
    { "requisitionId": 4, "number": "REQ-202611-0002", "requester": { "id": 2, "name": "อ.สมหญิง รักเรียน" },
      "location": "SC2-305", "issuedAt": "2026-11-14T13:00:00+07:00",
      "items": [ { "materialName": "ปากกาไวท์บอร์ด สีน้ำเงิน", "unit": "ด้าม", "issuedQty": 6 } ] }
  ]
}
```
- `summary` มี **วัสดุทุกรายการ** เรียงตามชื่อ · `issuedAt` = `acknowledgedAt` ของใบเบิก
- `summary[].requested` รวมจำนวนที่ขอเบิกตามวันที่ส่งใบเบิกในเดือนที่เลือกตามเวลาไทย โดยนับทั้งใบที่รอดำเนินการและใบที่จ่ายแล้ว ยกเว้นใบที่ยกเลิก
- `requisitions` = ใบที่จ่ายแล้ว (`ACKNOWLEDGED` ขึ้นไป รวมสถานะจัดส่ง) ซึ่ง `acknowledgedAt` อยู่ในเดือนนั้น · `[]` = FE แสดง "ไม่พบใบเบิกวัสดุที่จ่ายแล้วในเดือนที่เลือก"
- `purchaseRequestCount` นับคำขอจัดซื้อเพิ่มที่ `DONE` โดย `completedAt` อยู่ในเดือนที่เลือกตามเวลาไทย
- ถ้า `month` ไม่อยู่ในช่วง 1–12 หรือไม่ได้ส่ง `year` ตอบ 400

## 4. TypeScript types สำหรับ FE
ไม่ต้องพิมพ์ type เอง ให้ generate จาก yaml:
```bash
cd web && npm run gen:api      # สร้าง src/api/schema.d.ts
```
ทุกครั้งที่ yaml เปลี่ยนให้รันคำสั่งนี้ใหม่ และห้ามแก้ `schema.d.ts` ด้วยมือ (`src/api/types.ts` ตั้งชื่อย่อของ type และ `src/api/client.ts` เป็น wrapper ของ `fetch`)
