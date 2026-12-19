# 03: API Contract

> **ต้นฉบับคือ [openapi.yaml](openapi.yaml)** ไฟล์นี้เป็นคำอธิบายแบบอ่านง่าย ถ้าเนื้อหาไม่ตรงกันให้ยึด yaml
> ดูแบบสวย ๆ ได้โดยเปิด yaml ใน https://editor.swagger.io (วางเนื้อหาไฟล์ลงไป) หรือใช้ extension "OpenAPI (Swagger) Editor" ใน VS Code

## 1. กติกากลาง

| เรื่อง | กติกา |
|---|---|
| Base URL | ตอนรันจริง `http://localhost:3000/api/v1` · ตอนใช้ mock `http://localhost:4010` (FE ตั้งผ่าน env `VITE_API_BASE_URL`) |
| รูปแบบข้อมูล | JSON (`Content-Type: application/json`), ชื่อ field เป็น **camelCase** |
| Auth | `Authorization: Bearer <token>` ทุก endpoint ยกเว้น `POST /auth/login` · token เป็น JWT อายุ 8 ชม. payload `{ sub: userId, role }` |
| วันเวลา | ISO-8601 มี timezone (`2026-12-06T09:30:00+07:00`) · วันที่อย่างเดียว `YYYY-MM-DD` · ปีใน API เป็น ค.ศ. เสมอ |
| ID | integer |
| Enum | ตัวพิมพ์ใหญ่ภาษาอังกฤษ (ดู [01-domain.md](01-domain.md#2-enum-ค่าที่ส่งใน-api--ข้อความที่แสดงบน-ui)) |
| Field ว่าง | ส่ง `null` (ห้ามตัด field ทิ้ง ห้ามส่ง `""` แทน null) |
| Pagination | query `?page=1&pageSize=20` → response `{ items, total, page, pageSize }` (ใช้กับ list ของ materials, requisitions, purchase-requests, stock-receipts) |
| Action ที่เปลี่ยนสถานะ | ใช้ `POST /resource/{id}/<action>` (cancel, acknowledge, prepare) ตอบกลับเป็น resource ตัวเต็มที่อัปเดตแล้ว |
| Error | รูปแบบเดียวทั้งระบบ (ด้านล่าง) · `message` เป็นภาษาไทยที่ FE แสดงผู้ใช้ได้ทันที |
| CORS | BE อนุญาต origin `http://localhost:5173` |

### รูปแบบ Error
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "ข้อมูลไม่ถูกต้อง",
    "details": [ { "field": "otherLocation", "message": "กรุณาเลือกห้องหรือระบุสถานที่จัดกิจกรรม" } ]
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
| 409 | `INSUFFICIENT_AVAILABLE` | ส่งใบเบิกแต่ยอดที่เบิกได้ไม่พอ | ไฮไลต์รายการใน `error.items` (มี `available` ล่าสุด) |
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
| POST | `/requisitions` | REQUESTER | F1 | ส่งใบเบิก |
| GET | `/requisitions/mine` | REQUESTER | F4, F5 | ใบเบิกของฉัน |
| GET | `/requisitions?month&requester&location&number&status` | OFFICER | F4 | รายการใบเบิกทั้งหมด |
| GET | `/requisitions/{id}` | OFFICER / เจ้าของ | F1, F4, F5 | รายละเอียดใบเบิก |
| POST | `/requisitions/{id}/cancel` | REQUESTER (เจ้าของ) | F5 | ยกเลิก (`PENDING → CANCELLED`) |
| POST | `/requisitions/{id}/acknowledge` | OFFICER | F4 | รับทราบ + จ่ายจริง (`PENDING → ACKNOWLEDGED`) |
| POST | `/requisitions/{id}/prepare` | OFFICER | F4 | จัดเตรียมเสร็จสิ้น (`ACKNOWLEDGED → PREPARED`) |
| POST | `/purchase-requests` | REQUESTER | F2 | ส่งคำขอจัดซื้อ |
| GET | `/purchase-requests/mine` | REQUESTER | F2 | ติดตามสถานะคำขอของฉัน |
| GET | `/purchase-requests?status` | OFFICER | F2 | รายการคำขอทั้งหมด |
| GET | `/purchase-requests/{id}` | OFFICER / เจ้าของ | F2 | รายละเอียดคำขอ |
| PATCH | `/purchase-requests/{id}/status` | OFFICER | F2 | `PENDING → IN_PROGRESS → DONE` |
| POST | `/purchase-requests/{id}/cancel` | REQUESTER (เจ้าของ) | F2 | ยกเลิกคำขอที่ยังเป็น `PENDING` (BR-16) |
| POST | `/stock-receipts` | OFFICER | F6 | บันทึกรับเข้า |
| GET | `/stock-receipts?materialId` | OFFICER | F6 | ประวัติรับเข้า |
| GET | `/notifications?unread` | ทุก role | ทุก flow | แจ้งเตือน + `unreadCount` |
| POST | `/notifications/{id}/read` | เจ้าของ | ทุก flow | อ่านแล้ว (204) |
| GET | `/reports/monthly?year&month` | OFFICER | F3 | รายงานรายเดือน |
| GET | `/deliveries?scope=queue\|mine\|history` | COURIER | UC-10 | คิวงานจัดส่ง / งานของฉัน / ประวัติ |
| GET | `/deliveries/{id}` | COURIER | UC-10 | รายละเอียดงาน (งานในคิว หรือของตัวเอง) |
| POST | `/deliveries/{id}/accept` | COURIER | UC-10 | รับงาน (`PREPARED → ASSIGNED`) |
| POST | `/deliveries/{id}/release` | COURIER (ผู้รับงาน) | UC-10 | คืนงาน (`ASSIGNED → PREPARED`) |
| POST | `/deliveries/{id}/start` | COURIER (ผู้รับงาน) | UC-10 | เริ่มจัดส่ง (`ASSIGNED → OUT_FOR_DELIVERY`) ได้เมื่อถึงวันที่ต้องการ |
| POST | `/deliveries/{id}/deliver` | COURIER (ผู้รับงาน) | UC-10 | multipart: ยืนยันการจัดส่ง + รูปหลักฐาน (`OUT_FOR_DELIVERY → DELIVERED`) |
| GET | `/requisitions/{id}/delivery-photos/{photoId}` | เจ้าของ / OFFICER / ผู้จัดส่งของงาน | UC-03, UC-10 | รูปหลักฐาน (ต้องมี token) |

`POST /requisitions` รับ `fulfillmentMethod` (default `PICKUP`) + `delivery` และ `GET /requisitions?status=PREPARED` รวมสถานะจัดส่งด้วย — schema เต็มอยู่ใน `openapi.yaml`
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
Request (3 แบบ):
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
BE validate ตามลำดับ (ข้อไหนไม่ผ่านให้หยุดแล้วตอบทันที):
1. รูปแบบข้อมูล: `type` อยู่ใน enum, `items` ≥ 1, `requestedQty` เป็นจำนวนเต็ม ≥ 1, `materialId` ไม่ซ้ำและมีอยู่จริง, `roomId` (ถ้ามี) มีอยู่จริง → ไม่ผ่านตอบ 400
2. BR-3: `ROOM_ACTIVITY` ต้องมี `roomId` หรือ `otherLocation` (ไม่ว่าง) · `OFFICIAL` ไม่ต้องระบุอะไรเพิ่ม → ไม่ผ่านตอบ 400 · field ที่ไม่เกี่ยวกับ type ให้บันทึกเป็น null
3. ใน DB transaction: คำนวณ `available` ของแต่ละรายการ ถ้ามีรายการที่ `requestedQty > available` ตอบ 409 พร้อม **ทุกรายการ** ที่ไม่พอ
4. ออกเลข `REQ-YYYYMM-NNNN` → บันทึก (status `PENDING`) → สร้าง Notification ให้ OFFICER ทุกคน → commit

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
  "items": [
    { "materialId": 1, "materialCode": "ST-001", "materialName": "ปากกาไวท์บอร์ด สีน้ำเงิน",
      "model": "Pilot WBMK-M", "unit": "ด้าม", "requestedQty": 2, "issuedQty": 2 }
  ]
}
```
- `location` = ข้อความแสดงผลที่ BE สร้างให้ (ชื่อห้อง / สถานที่อื่น / งานราชการ) FE ใช้แสดงในตารางได้เลย
- `issuedQty: null` = ยังไม่รับทราบ

### `POST /requisitions/{id}/acknowledge`
```json
{ "items": [ { "materialId": 1, "issuedQty": 2 }, { "materialId": 4, "issuedQty": 1 } ] }
```
BE:
1. ใบต้องเป็น `PENDING` ไม่งั้นตอบ 409 `INVALID_STATUS_TRANSITION` (เช่น ผู้เบิกยกเลิกไปแล้ว หรือเจ้าหน้าที่อีกคนรับทราบไปแล้ว)
2. `items` ต้องมี materialId **ครบทุกรายการในใบ ไม่ขาดไม่เกิน** และ `0 ≤ issuedQty ≤ requestedQty` ไม่งั้นตอบ 400
3. ใน transaction: บันทึก `issuedQty` ของแต่ละรายการ, `acknowledgedAt = now`, `acknowledgedBy`, `status = ACKNOWLEDGED` → สร้าง Notification `REQUISITION_ACKNOWLEDGED` ให้ผู้เบิก
4. ตอบ 200 `Requisition` ที่อัปเดตแล้ว

> ไม่ต้องเช็คยอดคงเหลือติดลบแยก เพราะยอดถูกจองไว้ตั้งแต่ตอนส่งใบเบิกแล้ว (`issuedQty ≤ requestedQty ≤ ยอดที่จองไว้`)

### `POST /requisitions/{id}/prepare` และ `POST /requisitions/{id}/cancel`
ไม่มี body
- `prepare`: OFFICER, ใบต้องเป็น `ACKNOWLEDGED` → `PREPARED`, `preparedAt`, `preparedBy` → แจ้งผู้เบิก (`REQUISITION_PREPARED`)
- `cancel`: REQUESTER เจ้าของใบ (ใบคนอื่นตอบ 404), ใบต้องเป็น `PENDING` → `CANCELLED`, `cancelledAt` → แจ้งเจ้าหน้าที่ทุกคน (`REQUISITION_CANCELLED`)
- สถานะไม่ตรงตอบ 409 `INVALID_STATUS_TRANSITION` พร้อม message ภาษาไทยที่บอกเหตุผล

### `POST /purchase-requests`
```json
{ "materialId": 3, "quantity": 10, "reason": "ใช้ในงานสัมมนาปลายภาค", "neededDate": "2026-12-20" }
```
หรือ (วัสดุที่ไม่มีในระบบ)
```json
{ "materialName": "ปากกาเลเซอร์พรีเซนต์", "spec": "แบบชาร์จ USB-C", "unit": "อัน",
  "quantity": 2, "reason": "ใช้สอนในห้องบรรยาย", "neededDate": "2027-01-05" }
```
- ต้องมี `materialId` **หรือ** `materialName` (ถ้ามาทั้งคู่ให้ยึด `materialId`) · `neededDate` ต้องไม่เป็นวันในอดีต (เทียบตามเวลาไทย)
- ถ้าส่ง `materialId` BE เติม `materialName` และ `unit` จากข้อมูลวัสดุ
- วัสดุที่มีในระบบต้องขอจำนวนมากกว่า `available` (รวมจำนวนของวัสดุเดียวกันทุกรายการ) ถ้าไม่เกินตอบ 400 `VALIDATION_ERROR` ที่ `quantity` / `additionalItems[i].quantity` (BR-15)
- Response 201: `PurchaseRequest` (`status: "PENDING"`)

### `PATCH /purchase-requests/{id}/status`
`{ "status": "DONE" }` → 200 `PurchaseRequest` (`completedAt`, `completedBy` มีค่า) · เป็น `DONE` อยู่แล้วตอบ 409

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
      "message": "ใบเบิกใหม่ REQ-202612-0002 จาก อ.สมชาย ใจดี: ปากกาไวท์บอร์ด สีน้ำเงิน 2 ด้าม, แปรงลบกระดานไวท์บอร์ด 1 อัน",
      "refType": "REQUISITION", "refId": 7, "isRead": false, "createdAt": "2026-12-06T09:30:00+07:00" }
  ],
  "unreadCount": 1
}
```
รูปแบบข้อความที่ BE สร้าง:

| type | message |
|---|---|
| `NEW_REQUISITION` | `ใบเบิกใหม่ {number} จาก {ชื่อผู้เบิก}: {ชื่อวัสดุ} {จำนวน} {หน่วย}, ...` (ตาม FR-12) |
| `REQUISITION_CANCELLED` | `{ชื่อผู้เบิก} ยกเลิกใบเบิก {number}` |
| `REQUISITION_ACKNOWLEDGED` | `เจ้าหน้าที่พัสดุรับทราบใบเบิก {number} แล้ว กำลังจัดเตรียมวัสดุ` |
| `REQUISITION_PREPARED` | `ใบเบิก {number} จัดเตรียมเสร็จสิ้น สามารถมารับวัสดุได้` |
| `NEW_PURCHASE_REQUEST` | `คำขอจัดซื้อใหม่จาก {ชื่อผู้เบิก}: {ชื่อวัสดุ} {จำนวน} {หน่วย}` |
| `PURCHASE_REQUEST_DONE` | `คำขอจัดซื้อ {ชื่อวัสดุ} {จำนวน} {หน่วย} ดำเนินการเสร็จสิ้นแล้ว` |
| `REQUISITION_AUTO_CREATED` | `ระบบสร้างใบเบิก {เลขใบเบิก} ให้แล้วจากคำขอจัดซื้อ PR-{NNNN} รอเจ้าหน้าที่รับทราบ` |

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
- `requisitions` = ใบที่ `ACKNOWLEDGED` / `PREPARED` ซึ่ง `acknowledgedAt` อยู่ในเดือนนั้น · `[]` = FE แสดง "ไม่พบรายการเบิกในเดือนที่เลือก"
- `purchaseRequestCount` นับจำนวนคำขอจัดซื้อเพิ่มที่ส่งในเดือนที่เลือกตามเวลาไทย โดยรวมทุกสถานะ
- ถ้า `month` ไม่อยู่ในช่วง 1–12 หรือไม่ได้ส่ง `year` ตอบ 400

## 4. TypeScript types สำหรับ FE
ไม่ต้องพิมพ์ type เอง ให้ generate จาก yaml:
```bash
npx openapi-typescript ../docs/openapi.yaml -o src/api/schema.d.ts
```
แล้วใช้ร่วมกับ `openapi-fetch` (หรือเขียน wrapper `fetch` เอง) ทุกครั้งที่ yaml เปลี่ยนให้รันคำสั่งนี้ใหม่
BE ใช้ไฟล์ที่ generate นี้เป็น type ของ response ได้เหมือนกัน
