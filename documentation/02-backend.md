# 02 — Back-end (`server/`)

NestJS 11 + Prisma 6 + SQLite, prefix `/api/v1`, พอร์ต 3000
ทุก path ด้านล่างเป็น relative จาก `server/` (โค้ดอยู่ใน `server/src/`)

## 1. ภาพรวม module

`app.module.ts` รวม module ดังนี้ (ลำดับ: `PrismaModule`, `StockModule`, `NotificationsModule`, `AuthModule`, `CatalogModule`,
`MaterialsModule`, `RequisitionsModule`, `DeliveriesModule`, `PurchaseRequestsModule`, `StockReceiptsModule`, `ReportsModule`)

```mermaid
flowchart TD
  Auth[AuthModule<br/>guards ทั้งระบบ] --> Prisma
  Catalog[CatalogModule] --> Prisma
  Materials[MaterialsModule] --> Stock
  Req[RequisitionsModule] --> Stock
  Req --> Notif
  Del[DeliveriesModule] --> Notif
  Del --> Prisma
  PR[PurchaseRequestsModule] --> Notif
  PR -- สร้างใบเบิกอัตโนมัติ --> Req
  PR --> Stock
  SR[StockReceiptsModule] --> Prisma
  Rep[ReportsModule] --> Prisma
  Rep -. ใช้ ISSUED_STATUSES .-> StockCalc[stock.calc]
  Stock[StockModule @Global<br/>StockService] --> Prisma
  Notif[NotificationsModule] --> Prisma
  Prisma[(PrismaModule<br/>PrismaService)]
```

ตาราง endpoint ทั้งหมด (role จาก decorator `@Roles` — ถ้าไม่ระบุ = ผู้ที่ login แล้วทุกคน)

| Method + path | Role | Controller → service |
|---|---|---|
| `POST /auth/login` (`@Public`) | – | `auth/auth.controller.ts` → `AuthService.login` |
| `GET /auth/me` | ทุกคน | `AuthController.me` |
| `GET /categories`, `GET /rooms` | ทุกคน | `catalog/catalog.controller.ts` |
| `GET /materials` | ทุกคน | `materials/materials.controller.ts` → `MaterialsService.list` |
| `POST /materials`, `PATCH /materials/:id`, `DELETE /materials/:id` (204) | OFFICER | `MaterialsService.create/update/archive` |
| `GET /materials/:id/image` (`@Public`) | – | `MaterialsService.image` |
| `POST /requisitions` | REQUESTER | `RequisitionsService.create` |
| `GET /requisitions/mine` | REQUESTER | `listMine` |
| `GET /requisitions` | OFFICER | `listAll` |
| `GET /requisitions/:id` | REQUESTER (เฉพาะของตัวเอง), OFFICER | `getForUser` |
| `PATCH /requisitions/:id/location` | OFFICER | `updateLocation` |
| `POST /requisitions/:id/cancel` | REQUESTER | `cancel` |
| `POST /requisitions/:id/acknowledge` | OFFICER | `acknowledge` |
| `POST /requisitions/:id/prepare` | OFFICER | `prepare` |
| `POST /requisitions/:id/confirm-receipt` | REQUESTER (เฉพาะของตัวเอง), OFFICER | `confirmReceipt` |
| `GET`, `POST /requisitions/:id/pdf` | OFFICER | `RequisitionDocumentsService.getPdf` |
| `GET /requisitions/:id/delivery-photos/:photoId` | ผู้มีสิทธิ์เห็นใบเบิกหรืองานนั้น | `DeliveriesService.photo` |
| `GET /requisition-signatures`, `PUT /requisition-signatures/approver`, `PUT /requisition-signatures/officer` | OFFICER | `requisition-signatures.controller.ts` → `RequisitionDocumentsService` |
| `GET /deliveries?scope=queue\|mine\|history`, `GET /deliveries/:id` | COURIER | `DeliveriesService.list/get` |
| `POST /deliveries/:id/accept`, `release`, `start`, `deliver` | COURIER | `DeliveriesService.accept/release/start/deliver` |
| `GET/PUT /couriers/me/availability` | COURIER | `CourierAvailabilityService.isAvailable/set` |
| `GET /couriers/availability` | REQUESTER | `CourierAvailabilityService.summary` |
| `GET /supply-reviews/mine`, `PUT /supply-reviews/materials/:materialId/mine` | REQUESTER | `SupplyReviewsService` |
| `GET /supply-reviews/summary`, `GET /supply-reviews/materials/:materialId` | OFFICER | `SupplyReviewsService` |
| `GET /points/me`, `GET /points/me/transactions` | REQUESTER | `PointsService` |
| `GET /rewards` | REQUESTER, OFFICER | `RewardsService.list` |
| `POST /rewards`, `PUT /rewards/:id` | OFFICER | `RewardsService.create/update` |
| `POST /rewards/:id/redeem`, `GET /redemptions/mine` | REQUESTER | `RewardsService.redeem/listMine` |
| `GET /redemptions`, `POST /redemptions/:id/hand-over` | OFFICER | `RewardsService.listAll/handOver` |
| `POST /redemptions/:id/cancel` | REQUESTER (เฉพาะของตัวเอง), OFFICER | `RewardsService.cancel` |
| `POST /purchase-requests` | REQUESTER | `PurchaseRequestsService.create` |
| `GET /purchase-requests/mine` | REQUESTER | `listMine` |
| `GET /purchase-requests` | OFFICER | `listAll` |
| `GET /purchase-requests/:id` | REQUESTER (เฉพาะของตัวเอง), OFFICER | `getForUser` |
| `POST /purchase-requests/:id/cancel` | REQUESTER | `cancel` |
| `PATCH /purchase-requests/:id/status` | OFFICER | `updateStatus` |
| `POST /stock-receipts`, `GET /stock-receipts` | OFFICER | `StockReceiptsService.create/list` |
| `GET /notifications`, `POST /notifications/:id/read` (204) | ทุกคน (own only) | `NotificationsService` |
| `GET /reports/monthly?year&month` | OFFICER | `ReportsService.monthly` |
| `GET /static/materials/{code}.jpg` | สาธารณะ (นอก prefix) | `app.setup.ts` `useStaticAssets` |

## 2. แต่ละ module

### 2.1 `auth/` — การยืนยันตัวตนและสิทธิ์

| ไฟล์ | บทบาท |
|---|---|
| `auth/auth.module.ts` | ลงทะเบียน `JwtModule` (global, secret จาก `appConfig()`, `expiresIn: 8h`) และผูก `APP_GUARD` 2 ตัวตามลำดับ **JwtAuthGuard → RolesGuard** |
| `auth/auth.service.ts` | `login(email, password)`: หา user ด้วย email (trim + lowercase), `bcrypt.compare`, sign payload `{sub, role}`; ผิดทั้งกรณี email/รหัส → `AppException.invalidCredentials()` (401); `toUserDto` ไม่ส่ง `passwordHash` |
| `auth/jwt-auth.guard.ts` | อ่าน `@Public()` ผ่าน `Reflector`; ตรวจ `Authorization: Bearer`; verify token; โหลด user จาก DB (ถ้าไม่มี → 401); ใส่ `req.user` |
| `auth/roles.guard.ts` | อ่าน `@Roles(...)` (ระดับ method/class) ถ้า role ไม่อยู่ในรายการ → 403 `FORBIDDEN` (**BR-1**) |
| `auth/auth.decorators.ts` | `@Public()`, `@Roles(...)`, `@CurrentUser()` |
| `auth/auth.controller.ts` | `login` (HTTP 200), `me` |

### 2.2 `catalog/` — หมวดหมู่และห้อง

`catalog/catalog.controller.ts`: `GET /categories` (เรียงตาม id), `GET /rooms` (เรียงชื่อด้วย `compareNames`)

### 2.3 `materials/` — รายการวัสดุ

- `materials/materials.service.ts` `list(query, userId, baseUrl)`: โหลดวัสดุ (กรอง `categoryId` ใน DB) → กรอง `q` (ชื่อหรือรหัส, contains, ไม่สนตัวพิมพ์ — ทำใน JS เพราะ `LIKE` ของ SQLite เป็น case-insensitive เฉพาะ ASCII) → เรียง → แบ่งหน้า → เรียก `StockService.getStockSummary` เฉพาะวัสดุในหน้านั้น → ประกอบ `balance`, `available`, `imageUrl` แบบ absolute
- `create` / `update` / `archive` (เจ้าหน้าที่): รูปที่อัปโหลดเก็บในตาราง `MaterialImage` เป็น webp; ลบวัสดุ = ใส่ `archivedAt` ประวัติเดิมยังอยู่
- `materials/material-sort.ts`: `sortMaterials` (`name` = ตามตัวอักษรไทย/อังกฤษ; `frequency` = จำนวนรายการที่ **ผู้เบิกคนนี้** ได้รับจริง `issuedQty > 0` มาก→น้อย แล้วตามชื่อ), `countFrequency`
- `common/collation.ts`: `compareNames` ใช้ `Intl.Collator('en', {numeric, sensitivity:'base'})` ให้ Latin ก่อน แล้วไทย ก-ฮ โดยข้ามสระนำ (เ แ โ ใ ไ)
- `common/http/public-url.ts`: `publicBaseUrl(req)`/`absoluteUrl` แปลง `/static/materials/x.jpg` เป็น URL เต็ม

### 2.4 `stock/` — การคำนวณยอด (หัวใจของระบบ)

ดูรายละเอียดใน §3

### 2.5 `requisitions/` — ใบเบิก

| ไฟล์ | บทบาท |
|---|---|
| `requisitions.controller.ts` | route + `@Roles` + `ZodValidationPipe` + `ParseIdPipe` |
| `requisition.schemas.ts` | `createRequisitionSchema` (ชั้น 1: รูปแบบ, BR-2 จำนวนเต็มบวก, BR-4 ห้ามวัสดุซ้ำด้วย `superRefine`), `acknowledgeSchema`, `listRequisitionsSchema` (filter `month` `YYYY-MM`, `requester`, `location`, `number`, `status`, page) |
| `requisition.rules.ts` | `resolveLocation` (BR-3), `resolveDelivery` (BR-D1, D2), `displayLocation` (`room.name ?? otherLocation ?? ''`), `validateAcknowledgeItems` (BR-11) |
| `requisition-status.ts` | state machine: `REQUISITION_TRANSITIONS`, `canTransition`, `assertTransition` (ข้อความ 409 ภาษาไทยตามสถานะ) |
| `requisition-number.ts` | `requisitionPrefix`, `nextRequisitionNumber` (BR-7) |
| `requisition.mapper.ts` | `toRequisitionDto`, `toRequisitionSummaryDto`, `include` ที่ใช้ซ้ำ |
| `requisitions.service.ts` | `create`, `createInTx` (ใช้ร่วมกับใบเบิกอัตโนมัติ), `listMine`, `listAll`, `getForUser`, `updateLocation`, `cancel`, `acknowledge`, `prepare` |
| `requisition-transition.ts` | `transitionRequisition()` เปลี่ยนสถานะแบบ conditional update ใช้ร่วมกับ `deliveries/` |
| `requisition-documents.service.ts`, `requisition-pdf.ts`, `requisition-signatures.controller.ts` | ใบเบิก PDF และลายเซ็น: ออก PDF ได้ตั้งแต่ `PREPARED` เมื่อมีลายเซ็นผู้อนุมัติและลายเซ็นของเจ้าหน้าที่ผู้จัดเตรียม; `POST` ครั้งแรกบันทึกชื่อและลายเซ็นลง `RequisitionDocumentSignatures` เอกสารเก่าจึงไม่เปลี่ยนตามการตั้งค่าใหม่ |

ลำดับตรวจของ `create` (ตาม 03-api-contract): (1) shape ผ่าน zod + วัสดุ/ห้องต้องมีจริง → 400, (2) BR-3 location และข้อมูลการจัดส่ง → 400,
(3) ใน transaction ตรวจ `available` ล่าสุด → 409, (4) ออกเลข, status `PENDING`, สร้าง notification, commit
`listAll` กรอง `month` ด้วยช่วงเวลา Bangkok (`bangkokMonthRange`), กรอง `requester/location/number` แบบ contains ใน JS,
เรียง `PENDING` ก่อน แล้ว `requestedAt` ใหม่→เก่า, แบ่งหน้าด้วย `paginate`

### 2.6 `purchase-requests/` — คำขอจัดซื้อเพิ่ม

- `purchase-request.schemas.ts`: `quantity` จำนวนเต็มบวก (BR-2), ต้องมี `materialId` **หรือ** `materialName` (BR-10), `reason` บังคับ, `neededDate` เป็น `YYYY-MM-DD` ที่เป็นวันจริง และ **ไม่ใช่อดีต** (เทียบวันที่ Bangkok); มี `requisitionType` + สถานที่ (กฎ BR-3) และ `additionalItems` สูงสุด 49 รายการ
- `purchase-requests.service.ts`: `create` (ถ้ามี `materialId` ดึงชื่อ/หน่วยจากวัสดุ — `materialId` ชนะ; จำนวนต้องมากกว่ายอดที่เบิกได้ BR-15; สร้างสถานะ `PENDING` BR-8; แจ้งเตือนเจ้าหน้าที่ใน transaction เดียวกัน), `listMine`, `listAll` (กรอง `month`, `requester`, `location`, `material`, `status`), `getForUser` (ผู้เบิกเห็นเฉพาะของตัวเอง ไม่งั้น 404), `cancel` (เฉพาะ `PENDING` BR-16), `updateStatus` (`PENDING → IN_PROGRESS → DONE` ด้วย conditional `updateMany`, ข้ามขั้นหรือซ้ำ → 409)
- `DONE` รันใน `stock.runExclusive`: ถ้ายอดที่เบิกได้ไม่พอ → 409 `INSUFFICIENT_AVAILABLE`; ถ้าพอ แจ้งผู้เบิกและสร้างใบเบิก `PENDING` ด้วย `RequisitionsService.createInTx` ใน transaction เดียวกัน (ข้ามวัสดุที่ไม่มีในระบบ; คำขอเก่าที่ไม่มี `requisitionType` ไม่สร้าง) **ไม่บันทึกรับเข้าให้**

### 2.7 `stock-receipts/` — รับเข้าวัสดุ

- `stock-receipt.schemas.ts`: `quantity` จำนวนเต็มบวก, `receivedAt` เป็น string/null/ไม่ส่ง
- `received-at.ts` `resolveReceivedAt` (BR-14): null/ว่าง → ตอนนี้; `YYYY-MM-DD` ของวันนี้ → ตอนนี้; ไม่มี offset = เวลา Bangkok; อนาคตเกิน `CLOCK_SKEW_MS` (60 วินาที) → 400 "วันที่รับเข้าต้องไม่เป็นวันในอนาคต"
- `stock-receipts.service.ts`: `create` (แค่ insert `StockReceipt` — balance/available เพิ่มเองเพราะคำนวณจาก receipts), `list` (เรียง `receivedAt` ใหม่→เก่า, กรอง `materialId`)
- ทั้ง controller เป็น `@Roles('OFFICER')`

### 2.8 `notifications/` — การแจ้งเตือน

ดู §6

### 2.9 `reports/` — รายงานรายเดือน

ดู §7

### 2.9.1 `deliveries/` — งานจัดส่งวัสดุ (UC-10)

| ไฟล์ | บทบาท |
|---|---|
| `deliveries.controller.ts` | ทุก endpoint `@Roles('COURIER')` (`deliver` เป็น multipart) |
| `deliveries.service.ts` | `list(scope)`, `get`, `accept`, `release`, `start`, `deliver`, `photo` |
| `delivery.rules.ts` | การเรียงคิว, `due` (`OVERDUE` / `TODAY` / `UPCOMING`), `validateDeliveryEvidence` (BR-D7) |
| `delivery.schemas.ts`, `delivery.mapper.ts` | รูปแบบ request และ response |

- คิว = ใบ `DELIVERY` ที่ `PREPARED` ไม่มีตารางคิวแยก เรียงตามวันที่ต้องการ → ช่วงเวลา → จัดเตรียมเสร็จก่อน
- งานที่คนอื่นรับไปแล้วเปิดดูไม่ได้ (404)
- รูปหลักฐาน ≤ 5 MB (JPEG/PNG/WebP) แปลงเป็น WebP กว้างหรือสูงไม่เกิน 1600px และตัด EXIF ทิ้ง เก็บใน `DeliveryPhoto`

### 2.10 `prisma/` — การเข้าถึงฐานข้อมูล

`prisma/prisma.service.ts`: `PrismaService extends PrismaClient` (connect/disconnect ตาม lifecycle) และ type `Tx` (`Prisma.TransactionClient`),
`Db` (client หรือ transaction) — service จึงรับได้ทั้งสองแบบเพื่ออ่าน/เขียนภายใน transaction เดียวกัน (เช่น `StockService.getStockSummary(ids, tx)`)
schema: `prisma/schema.prisma`, migration 12 ชุดใน `prisma/migrations/` (ล่าสุด `20261222120000_handover_method`)

### 2.11 `common/` — ส่วนกลาง

| ไฟล์ | บทบาท |
|---|---|
| `common/errors/app.exception.ts` | `AppException` + factory: `validation`, `field`, `invalidCredentials`, `unauthorized`, `forbidden`, `notFound`, `insufficientAvailable(items)`, `invalidTransition(msg)` |
| `common/errors/error-codes.ts` | `ErrorCode` และ `DefaultMessage` (ข้อความไทย) |
| `common/errors/all-exceptions.filter.ts` | global filter (ดู §8) |
| `common/validation/zod-validation.pipe.ts` | `ZodValidationPipe`, `parseOrThrow`, `formatPath` (`items[0].requestedQty`) |
| `common/validation/zod-setup.ts` | ตั้งข้อความ error default ภาษาไทยของ zod |
| `common/validation/common-schemas.ts` | `positiveInt`, `idInt`, `optionalText(max)`, `queryInt/Text/Bool`, `paginationShape` (page ≥ 1 default 1; pageSize 1–100 default 20) |
| `common/http/parse-id.pipe.ts` | `:id` ที่ไม่ใช่จำนวนเต็มบวก → 404 `NOT_FOUND` |
| `common/http/pagination.ts` | `paginate(all, page, pageSize)` → `{items,total,page,pageSize}` |
| `common/time/bangkok.ts` | เวลา Bangkok (ดู §9) |

## 3. การคำนวณ balance / available

ไฟล์: `stock/stock.calc.ts` (ฟังก์ชันบริสุทธิ์) + `stock/stock.service.ts` (อ่าน DB แล้วเรียก calc)
เป็น **จุดเดียว** ที่คำนวณยอด — ทุก endpoint (materials, create requisition ฯลฯ) ผ่านที่นี่ ไม่มีคอลัมน์ `balance` ในฐานข้อมูล

```text
balance   = opening + Σ stockReceipt.quantity − Σ issuedQty   (เฉพาะใบเบิกใน ISSUED_STATUSES)
reserved  = Σ requestedQty                                     (เฉพาะใบเบิกสถานะ PENDING)
available = balance − reserved
```

- `ISSUED_STATUSES = ['ACKNOWLEDGED','PREPARED','ASSIGNED','OUT_FOR_DELIVERY','DELIVERED','RECEIVED']` (export จาก `stock.calc.ts` ใช้ซ้ำใน `ReportsService`)
- ใบ `CANCELLED` ไม่นับทั้ง reserved และ issued → ยกเลิกแล้ว available คืนทันที (BR-12)
- `StockService.getStockSummary(materialIds?, db = prisma)` ทำ 3 query แบบขนาน: `openingStock`, `stockReceipt.groupBy(_sum)`, `requisitionItem` ของใบที่เป็น `PENDING` หรืออยู่ใน `ISSUED_STATUSES` → ส่งเข้า `computeStockFigures` ที่คืน `Map<materialId, {opening, received, issued, reserved, balance, available}>`
- `getOne(materialId, db)` เป็น wrapper หนึ่งวัสดุ
- ตัวอย่างข้อมูลตั้งต้น: ST-001 = 40 − (4+6) = **30**, จอง 2 (ใบ REQ-202612-0001) → available **28**; PP-001 = 20 + 10 − (12+18) = **0**

### เหตุการณ์ → ผลต่อยอด

| เหตุการณ์ | balance | available |
|---|---|---|
| ส่งใบเบิก (`PENDING`) | เท่าเดิม | ลด `requestedQty` (จอง) |
| ยกเลิกใบ `PENDING` | เท่าเดิม | คืน |
| รับทราบ (`ACKNOWLEDGED`, บันทึก `issuedQty`) | ลด `issuedQty` | การจองหายไป และ balance ลดเพียง `issuedQty` ดังนั้นส่วนต่าง `requestedQty − issuedQty` กลับเข้า available |
| จัดเตรียมเสร็จสิ้น (`PREPARED`) | เท่าเดิม | เท่าเดิม (BR-13) |
| รับงาน / คืนงาน / เริ่มจัดส่ง / จัดส่งแล้ว | เท่าเดิม | เท่าเดิม (BR-D8) |
| รับเข้าวัสดุ | เพิ่ม | เพิ่ม |

## 4. วงจรสถานะใบเบิก (state machine)

```mermaid
stateDiagram-v2
  [*] --> PENDING: POST /requisitions (ผู้เบิก)
  PENDING --> CANCELLED: cancel (ผู้เบิกเจ้าของใบ)
  PENDING --> ACKNOWLEDGED: acknowledge (เจ้าหน้าที่, บันทึก issuedQty)
  ACKNOWLEDGED --> PREPARED: prepare (เจ้าหน้าที่)
  PREPARED --> ASSIGNED: assign (ผู้จัดส่ง, เฉพาะใบ DELIVERY)
  ASSIGNED --> PREPARED: release (ผู้จัดส่งคนเดิม)
  ASSIGNED --> OUT_FOR_DELIVERY: start (ถึงวันที่ต้องการรับของ)
  OUT_FOR_DELIVERY --> DELIVERED: deliver
  CANCELLED --> [*]
  PREPARED --> RECEIVED: receive (เฉพาะใบ PICKUP, ยืนยันครบ 2 ฝ่าย)
  RECEIVED --> [*]
  DELIVERED --> [*]
```

นิยามอยู่ใน `requisitions/requisition-status.ts` — `REQUISITION_TRANSITIONS`:

| action | from | to |
|---|---|---|
| `cancel` | `PENDING` | `CANCELLED` |
| `acknowledge` | `PENDING` | `ACKNOWLEDGED` |
| `prepare` | `ACKNOWLEDGED` | `PREPARED` |
| `assign` | `PREPARED` (ใบ `DELIVERY`) | `ASSIGNED` |
| `release` | `ASSIGNED` | `PREPARED` |
| `start` | `ASSIGNED` | `OUT_FOR_DELIVERY` |
| `deliver` | `OUT_FOR_DELIVERY` | `DELIVERED` |
| `receive` | `PREPARED` (ใบ `PICKUP`) | `RECEIVED` |

การทำ action จากสถานะอื่น → `assertTransition` throw `409 INVALID_STATUS_TRANSITION` พร้อมข้อความไทยเฉพาะกรณี เช่น
"ไม่สามารถยกเลิกได้ เนื่องจากเจ้าหน้าที่พัสดุรับทราบใบเบิกนี้แล้ว", "ใบเบิกนี้ได้รับการรับทราบไปแล้ว", "ต้องรับทราบใบเบิกก่อน จึงจะกดจัดเตรียมเสร็จสิ้นได้"

เวลาที่บันทึกต่อสถานะ: `requestedAt` (ตอนสร้าง), `acknowledgedAt/acknowledgedById`, `preparedAt/preparedById`, `cancelledAt`, `assignedAt/courierId`, `outForDeliveryAt`, `deliveredAt`, `officerConfirmedAt/officerConfirmedById`, `requesterConfirmedAt`, `receivedAt`
`acknowledgedAt` คือ "วันที่จ่ายจริง" ที่รายงานรายเดือนใช้

## 5. Concurrency

เป้าหมาย: ห้ามเบิกเกิน `available` เมื่อมีคนส่งพร้อมกัน และห้ามเปลี่ยนสถานะซ้อนกัน

| ปัญหา | กลไก | ที่ไหน |
|---|---|---|
| 2 คนแย่งของชิ้นสุดท้าย (BR-6) | `StockService.runExclusive(fn)` — คิว promise ใน process เดียว ทำให้ "อ่าน available → insert" ของแต่ละคำขอรันทีละงาน เพราะ transaction ของ SQLite เริ่มแบบ DEFERRED ถ้าไม่ต่อคิว สอง transaction อาจอ่านเห็นยอดเดิมแล้วผ่านทั้งคู่ | `requisitions.service.ts` `create` ครอบ `this.prisma.$transaction(...)` ด้วย `this.stock.runExclusive(...)` |
| ตรวจ available ต้องเห็นข้อมูลล่าสุดและ atomic กับการ insert | ตรวจใน `$transaction` เดียวกับ insert, ส่ง `tx` เข้า `getStockSummary(ids, tx)`; ถ้าไม่พอ throw → rollback ไม่บันทึกอะไร | `create` |
| กดรับทราบ/ยกเลิก/จัดเตรียมพร้อมกัน | conditional update: `updateMany({ where: { id, status: from }, data: { status: to, ... } })` ถ้า `count === 0` แปลว่ามีคนเปลี่ยนไปก่อน → อ่านสถานะปัจจุบัน แล้ว `assertTransition` เพื่อสร้าง 409 ที่ตรงกับสถานะที่ชนะ | `requisitions/requisition-transition.ts` `transitionRequisition()` |
| ยกเลิก vs รับทราบพร้อมกัน | ใช้กลไกเดียวกัน — สองการกระทำนี้มี `from = PENDING` เหมือนกัน จึงชนะได้เพียงฝ่ายเดียว | `cancel`, `acknowledge` |
| ผู้จัดส่ง 2 คนกดรับงานพร้อมกัน (BR-D4) | กลไกเดียวกัน (`from = PREPARED`) สำเร็จคนเดียว อีกคนได้ 409 | `deliveries.service.ts` `accept` |
| เจ้าหน้าที่และผู้เบิกยืนยันการรับพร้อมกัน (BR-R1) | แต่ละฝ่าย `updateMany` ช่องของตัวเองก่อน (เฉพาะที่ยังว่าง) แล้วจึงอ่านว่าครบหรือยัง ใน transaction เดียว คนที่เขียนทีหลังเห็นว่าครบและเปลี่ยนเป็น `RECEIVED` จึงเกิดครั้งเดียว | `requisitions.service.ts` `confirmReceipt` |
| แลกของขวัญพร้อมกัน (BR-P6) | `updateMany` จองของก่อน (ต้องเปิดอยู่ ยังเหลือ และแต้มที่ใช้ตรงกัน) แล้วจึงรวมแต้มใน transaction เดียว แต้มไม่พอ → rollback การจอง · มี CHECK `stock >= 0` ในฐานข้อมูลอีกชั้น | `rewards.service.ts` `redeem` |
| มอบ ยกเลิกโดยเจ้าหน้าที่ และยกเลิกโดยผู้เบิกพร้อมกัน (BR-P7) | `updateMany` จาก `PENDING` สำเร็จฝ่ายเดียว ที่เหลือได้ 409 · unique `[redemptionId, type]` กันคืนแต้มซ้ำ | `rewards.service.ts` `closePending` |
| ให้แต้มมารับเองซ้ำหรือเกินเพดาน (BR-P1) | คิดหลังเปลี่ยนเป็น `RECEIVED` ใน transaction เดียวกันซึ่งถือ write lock อยู่แล้ว · unique `requisitionId` และ `[userId, pickupDay]` | `points.service.ts` `awardPickupInTx` |
| กดเปลี่ยนสถานะคำขอจัดซื้อซ้ำ หรือชนกับการยกเลิก | `updateMany` ที่มีเงื่อนไขสถานะเดิม ถ้า `count === 0` → 409; `DONE` ต่อคิว `runExclusive` ด้วยเพราะต้องจองยอด | `purchase-requests.service.ts` `updateStatus`, `cancel` |
| การเปลี่ยนสถานะ + แจ้งเตือน + `issuedQty` ต้องสำเร็จพร้อมกัน | ทั้งหมดอยู่ใน `$transaction` เดียว | `cancel`, `acknowledge`, `prepare`, `updateStatus`, `create`, `start`, `deliver` |

ข้อจำกัด: `runExclusive` ป้องกันได้เฉพาะ **instance เดียว** (in-process) ถ้ารันหลาย process ต้องเปลี่ยนเป็นฐานข้อมูลที่มี row lock/SERIALIZABLE
ทดสอบด้วย BE e2e: "race for the last flash drive (IT-003)", "two simultaneous acknowledgements", "cancel racing acknowledge" (ดู [04-testing.md](04-testing.md))

## 6. การสร้างการแจ้งเตือน (Notification)

`notifications/notifications.service.ts`

- `notifyOfficers(db, data)` — สร้าง 1 แถวต่อผู้ใช้ role `OFFICER` ทุกคน (`createMany`)
- `notifyCouriers(db, data)` — แบบเดียวกันสำหรับ role `COURIER`
- `notifyUser(db, userId, data)` — สร้างให้ผู้ใช้คนเดียว
- ทุกฟังก์ชันรับ `db` (transaction client) จึงถูก insert **ใน transaction เดียวกับ** การเปลี่ยนข้อมูล — ถ้า rollback แจ้งเตือนก็ไม่เกิด
- ข้อความสร้างจาก `notifications/notification-messages.ts` (`NotificationMessages.*`) ตามรูปแบบใน 03-api-contract; ใช้ร่วมกับ seed ด้วย

| `NotificationType` | ผู้รับ | สร้างที่ | ข้อความ | FE ไปที่ (`web/src/lib/nav.ts` `notificationHref`) |
|---|---|---|---|---|
| `NEW_REQUISITION` | เจ้าหน้าที่ทุกคน | `RequisitionsService.createInTx` | `ใบเบิกวัสดุใหม่ {number} จาก {ชื่อผู้เบิก}: {วัสดุ จำนวน หน่วย, ...}` | `/officer/requisitions/:refId` |
| `REQUISITION_CANCELLED` | เจ้าหน้าที่ทุกคน | `cancel` | `{ชื่อ} ยกเลิกใบเบิกวัสดุ {number}` | `/officer/requisitions/:refId` |
| `REQUISITION_ACKNOWLEDGED` | ผู้เบิกเจ้าของใบ | `acknowledge` | `เจ้าหน้าที่พัสดุรับทราบใบเบิก {number} แล้ว กำลังจัดเตรียมวัสดุ` | `/requisitions/:refId` |
| `REQUISITION_PREPARED` | ผู้เบิกเจ้าของใบ | `prepare` | `ใบเบิกวัสดุ {number} จัดเตรียมเสร็จสิ้น สามารถมารับวัสดุได้` (ให้จัดส่ง: `… รอผู้จัดส่งวัสดุนำไปส่ง`) | `/requisitions/:refId` |
| `NEW_DELIVERY_JOB` | ผู้จัดส่งทุกคน | `prepare` (ใบ `DELIVERY`) | `งานจัดส่งใหม่ {number}: ส่งที่ {สถานที่} วันที่ {25 ธ.ค. 2569}` | `/courier/deliveries/:refId` |
| `DELIVERY_STARTED` | ผู้เบิกเจ้าของใบ | `DeliveriesService.start` | `{ผู้จัดส่ง} เริ่มจัดส่งวัสดุตามใบเบิก {number} แล้ว` | `/requisitions/:refId` |
| `DELIVERED` | ผู้เบิกเจ้าของใบ | `DeliveriesService.deliver` | `ใบเบิกวัสดุ {number} จัดส่งถึงมือแล้ว` หรือ `… จัดส่งแล้ว (วางไว้ ณ จุดที่ระบุ ดูรูปหลักฐานได้ในใบเบิก)` | `/requisitions/:refId` |
| `RECEIPT_CONFIRMED_BY_OFFICER` | ผู้เบิกเจ้าของใบ | `confirmReceipt` (เจ้าหน้าที่กดก่อน) | `เจ้าหน้าที่พัสดุยืนยันว่าคุณมารับวัสดุตามใบเบิก {number} แล้ว กรุณากดยืนยันการรับวัสดุ` | `/requisitions/:refId` |
| `RECEIPT_CONFIRMED_BY_REQUESTER` | เจ้าหน้าที่ทุกคน | `confirmReceipt` (ผู้เบิกกดก่อน) | `{ชื่อ} ยืนยันว่ารับวัสดุตามใบเบิก {number} แล้ว กรุณากดยืนยันว่าผู้เบิกมารับแล้ว` | `/officer/requisitions/:refId` |
| `SUPPLY_REVIEW_REMINDER` | ผู้เบิกเจ้าของใบ | `SupplyReviewsService.remindInTx` (ตอนเป็น `RECEIVED` หรือ `DELIVERED`) | `ได้รับวัสดุตามใบเบิก {number} แล้ว รีวิววัสดุที่ยังไม่เคยรีวิวได้ {N} รายการ` | `/requisitions/:refId` |
| `PICKUP_POINTS` | ผู้เบิกเจ้าของใบ | `PointsService.awardPickupInTx` (ตอนเป็น `RECEIVED`) | `ได้รับ 10 แต้มจากการมารับวัสดุตามใบเบิก {number}` หรือ `ใบเบิก {number} ไม่ได้แต้มเพิ่ม เพราะ{เหตุผล}` | `/requisitions/:refId` |
| `NEW_REDEMPTION` | เจ้าหน้าที่ทุกคน | `RewardsService.redeem` | `{ชื่อ} แลกของขวัญ {ของขวัญ} รอมารับ` | `/officer/rewards` |
| `REDEMPTION_HANDED_OVER` | ผู้เบิกที่แลก | `RewardsService.handOver` | `ได้รับของขวัญ {ของขวัญ} แล้ว` | `/points?tab=redemptions` |
| `REDEMPTION_CANCELLED` | ผู้เบิกที่แลก | `RewardsService.cancel` (เฉพาะเจ้าหน้าที่ยกเลิก) | `เจ้าหน้าที่พัสดุยกเลิกการแลก {ของขวัญ} คืน {N} แต้มให้แล้ว` | `/points?tab=redemptions` |
| `NEW_PURCHASE_REQUEST` | เจ้าหน้าที่ทุกคน | `PurchaseRequestsService.create` | `คำขอจัดซื้อเพิ่มใหม่จาก {ชื่อ}: {วัสดุ จำนวน หน่วย}[ และอีก N รายการ]` | `/officer/purchase-requests/:refId` |
| `PURCHASE_REQUEST_DONE` | ผู้เบิกเจ้าของคำขอ | `updateStatus` | `คำขอจัดซื้อเพิ่ม {วัสดุ จำนวน หน่วย}[ และอีก N รายการ] ดำเนินการเสร็จสิ้นแล้ว` | `/requisitions/status?tab=purchases` |
| `REQUISITION_AUTO_CREATED` | ผู้เบิกเจ้าของคำขอ | `updateStatus` (`createRequisition`) | `ระบบสร้างใบเบิกวัสดุ {number} ให้แล้วจากคำขอจัดซื้อเพิ่ม PR-{NNNN} รอเจ้าหน้าที่พัสดุรับทราบ` | `/requisitions/:refId` |

การอ่าน: `GET /notifications` คืน **20 รายการล่าสุด** (ใหม่→เก่า) ของผู้ใช้เอง + `unreadCount` (นับทั้งหมด), `?unread=true` กรองเฉพาะที่ยังไม่อ่าน (BR-9);
`POST /notifications/:id/read` → 204, idempotent, ของคนอื่น → 404 (ใช้ `updateMany where {id, userId}`)

## 7. รายงานรายเดือน (`GET /reports/monthly?year=ค.ศ.&month=1-12`)

`reports/monthly-report.calc.ts` `computeMonthlySummary` (ฟังก์ชันบริสุทธิ์) และ `reports/reports.service.ts` `monthly`
ช่วงเวลา `[start, end)` = ต้นเดือนถึงต้นเดือนถัดไป ตามเวลา Bangkok (`bangkokMonthRange`)

```text
carriedOver (ยอดยกมา) = opening(recordedAt < start) + receipts(receivedAt < start) − issued(issuedAt < start)
received    (รับเข้า)  = receipts ในเดือน + opening ที่ recordedAt อยู่ในเดือน
issued      (จ่าย)    = Σ issuedQty ของใบที่ acknowledgedAt อยู่ในเดือน
closing     (คงเหลือ) = carriedOver + received − issued
```

- `issuedAt` = `Requisition.acknowledgedAt`; นับเฉพาะใบสถานะ `ISSUED_STATUSES` (`PENDING`/`CANCELLED` ไม่นับ)
- แสดง **ทุกวัสดุ** แม้ไม่มีความเคลื่อนไหว เรียงชื่อด้วย `compareNames`
- ส่วน `requisitions` ของ response = ใบที่รับทราบในเดือนนั้น (เรียง `acknowledgedAt` เก่า→ใหม่) พร้อม `location`, `issuedAt`, รายการ `issuedQty`
- `requested` ต่อวัสดุ (ใช้ในกราฟความต้องการวัสดุ) นับตามวันที่ส่งใบเบิก รวม `PENDING` ไม่รวม `CANCELLED`; `purchaseRequestCount` = คำขอจัดซื้อเพิ่มที่ `DONE` โดย `completedAt` อยู่ในเดือน
- ตัวอย่างยืนยันด้วยข้อมูลตั้งต้น: พ.ย. 2026 → ST-001 ยกมา 36 / รับ 0 / จ่าย 6 / คงเหลือ 30; PP-001 ยกมา 18 / จ่าย 18 / คงเหลือ 0 (ทดสอบใน `test/reports.e2e-spec.ts` และ `src/reports/monthly-report.calc.spec.ts`)
- ก.ย. 2026: opening stock (บันทึก 1 ก.ย.) และรับเข้า PP-001 10 รีม (15 ก.ย.) นับเป็น "รับเข้า" ของเดือนนั้น; ไม่มีใบเบิก

## 8. รูปแบบ error และ code

รูปแบบเดียวทั้งระบบ (`common/errors/app.exception.ts`):

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "ข้อมูลไม่ถูกต้อง",
             "details": [{ "field": "items[0].requestedQty", "message": "..." }] } }
```

และสำหรับ 409 ยอดไม่พอ `items: [{ materialId, materialName, requestedQty, available }]` (`available` ไม่ติดลบ — ใช้ `Math.max(0, …)`)

| HTTP | `code` | เกิดเมื่อ | ฟิลด์เสริม |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | zod ไม่ผ่าน, ละเมิด BR-2/3/4/10/11/14/15 หรือ BR-D2/D3/D7, JSON พัง (ข้อความ "รูปแบบข้อมูล JSON ไม่ถูกต้อง"), อ้างวัสดุ/ห้องที่ไม่มี | `details[]` |
| 401 | `INVALID_CREDENTIALS` | login ผิด | – |
| 401 | `UNAUTHORIZED` | ไม่มี/หมดอายุ/ปลอม token, user ถูกลบ | – |
| 403 | `FORBIDDEN` | role ไม่ถูกต้อง (BR-1) | – |
| 404 | `NOT_FOUND` | route ไม่มี, `:id` ไม่ใช่เลขหรือไม่พบ, เปิดของคนอื่น (BR-9) | – |
| 409 | `INSUFFICIENT_AVAILABLE` | BR-5/6 ยอดไม่พอ หรือปิดคำขอจัดซื้อทั้งที่ยอดไม่พอ | `items[]` |
| 409 | `INVALID_STATUS_TRANSITION` | เปลี่ยนสถานะไม่ได้ (ใบเบิก/คำขอจัดซื้อ) | – |
| 413 | `VALIDATION_ERROR` | body ใหญ่เกิน ("ข้อมูลที่ส่งมีขนาดใหญ่เกินไป") | – |
| 500 | `INTERNAL_ERROR` | error ที่ไม่ได้ดักไว้ (log stack, ซ่อนรายละเอียด) | – |

`AllExceptionsFilter.toErrorBody` แปลง: `AppException` → body ของตัวเอง, `HttpException` ของ Nest → map ตาม status (404→`NOT_FOUND`, 403→`FORBIDDEN`, 401→`UNAUTHORIZED`, 409→`INVALID_STATUS_TRANSITION`, อื่น ๆ 4xx→`VALIDATION_ERROR`),
error ดิบจาก body-parser → 4xx ตาม status, อื่น ๆ → 500 ข้อความ default ภาษาไทยอยู่ใน `error-codes.ts` (`DefaultMessage`)

## 9. Validation และเวลา Bangkok

**Validation (zod)** — schema อยู่ข้างโมดูล (`*.schemas.ts`) ใช้ผ่าน `new ZodValidationPipe(schema)` ทั้ง `@Body` และ `@Query`
`zod-setup.ts` ตั้งข้อความ default ภาษาไทย (`customError`), `formatPath` สร้าง field เช่น `items[0].materialId` ตามที่ contract ระบุ
query params ผ่าน helper `queryInt/queryText/queryBool` (ว่าง = undefined), pagination `pageSize` สูงสุด 100

**เวลา** (`common/time/bangkok.ts`) — UTC+07:00 คงที่ ไม่มี DST
`toBangkokIso` (ผลลัพธ์ `2026-12-06T09:30:00+07:00`), `bangkokDate(y,m,d,h,mi)`, `bangkokMonthRange`, `bangkokDateString`, `bangkokYearMonth` (ใช้เลขใบเบิก),
`isValidDateOnly`, `parseClientDateTime` (ไม่มี offset = เวลา Bangkok) — ค่า `DateTime` ใน DB เก็บเป็น UTC instant, `neededDate` ของคำขอจัดซื้อและ `deliveryDate` ของใบเบิกเก็บเป็น string `YYYY-MM-DD`

## 10. Seed data และ `db:reset`

`npm run db:reset` ทำ 2 ขั้น: นำ migration ไปใช้กับ SQLite (`prisma migrate deploy`) แล้วรัน `tsx prisma/seed.ts`
`prisma/seed-data.ts` `seedDatabase(prisma)` ใน transaction เดียว: `DELETE` ทุกตาราง (ลูกก่อน), `DELETE FROM sqlite_sequence` (รีเซ็ต autoincrement) แล้วใส่ข้อมูลด้วย id คงที่ — รันซ้ำได้เสมอ (ใช้ทั้ง `db:reset`, BE e2e และ system e2e)

| ข้อมูล | รายละเอียด |
|---|---|
| ผู้ใช้ 6 คน | requester1, requester2, officer, courier1, courier2, head — รหัสผ่าน `demo1234` (bcrypt) |
| หมวดหมู่ 4, ห้อง 6 | เครื่องเขียน / กระดาษ / อุปกรณ์คอมพิวเตอร์และไฟฟ้า / วัสดุงานบ้านงานครัว; SC2-201 … ห้องประชุมภาควิชา |
| วัสดุ 15 รายการ | `SEED_MATERIALS` (id, code, ชื่อ, หมวด, รุ่น, หน่วย, ยอดยกมา) เช่น ST-001 ปากกาไวท์บอร์ดสีน้ำเงิน (40), PP-001 กระดาษ A4 (20), IT-003 แฟลชไดรฟ์ (3); `imageUrl = /static/materials/{code}.jpg` |
| Opening stock | บันทึก 1 ก.ย. 2026 08:00 โดยเจ้าหน้าที่ |
| รับเข้า | PP-001 +10 รีม (15 ก.ย. 2026) |
| ใบเบิก 6 ใบ | ทุกใบเป็นแบบมารับเอง #1–#5 สถานะ `PREPARED` (ต.ค.–พ.ย. 2026), **#6 `REQ-202612-0001` สถานะ `PENDING`** (อ.สมหญิง ขอ ST-001 2 ด้าม ห้อง SC2-305) |
| คำขอจัดซื้อ 2 | #1 `DONE` (ปากกาสีดำ, ไม่มีในระบบ), #2 `PENDING` (PP-001 20 รีม โดย requester1 ใช้ที่ห้อง SC2-201) |
| แจ้งเตือนตั้งต้น | สำหรับเจ้าหน้าที่: ใบเบิก #6 และคำขอจัดซื้อ #2 (ยังไม่อ่าน) |

ยอดหลัง seed (ตรวจใน `test/catalog-materials.e2e-spec.ts`): ST-001 = 30/28, PP-001 = 0/0, ST-004 = 8 (ใบแรกที่ส่งหลังจากนี้จะได้เลข `REQ-202612-0002` ถ้าอยู่ในเดือน ธ.ค. 2026)
รูปวัสดุสร้างด้วย `npm run images:generate` (ใช้ `sharp`, เก็บใน `static/materials/` อยู่แล้ว ไม่ต้องรันซ้ำ)

## 11. ตาราง BR-1..BR-16 และ BR-D1..BR-D10 → จุดบังคับใช้ในโค้ด

(ข้อความกฎเต็มดู [`../docs/01-domain.md`](../docs/01-domain.md) ส่วนกฎธุรกิจ และ [`process.md`](../docs/feat-delivery/p3/process.md) ข้อ 4 สำหรับ BR-D; คอลัมน์ FE อ้างถึง `web/src`)

| BR | กฎ (ย่อ) | จุดบังคับใช้ (BE) | FE |
|---|---|---|---|
| BR-1 | เฉพาะ `REQUESTER` ส่ง/ยกเลิกใบเบิกและแจ้งจัดซื้อ | `auth/roles.guard.ts` `RolesGuard.canActivate` + `@Roles('REQUESTER')` ใน `requisitions.controller.ts` (`create`, `mine`, `cancel`) และ `purchase-requests.controller.ts` (`create`, `mine`); `@Roles('OFFICER')` ที่ acknowledge/prepare/list/stock-receipts/reports | `lib/nav.ts` `isPathAllowed`, `features/auth/AuthGate.tsx` |
| BR-2 | จำนวนเป็นจำนวนเต็มบวก ≥ 1 | `common/validation/common-schemas.ts` `positiveInt` ใช้ใน `requisition.schemas.ts`, `purchase-request.schemas.ts`, `stock-receipt.schemas.ts` | `lib/cart.ts` `parseQty` |
| BR-3 | `ROOM_ACTIVITY` ต้องมี `roomId` หรือ `otherLocation` (roomId ชนะ), `OFFICIAL` ไม่ต้องระบุอะไรเพิ่ม | `requisitions/requisition.rules.ts` `resolveLocation` (เรียกใน `RequisitionsService.create`); ฟิลด์ที่ไม่เกี่ยวเก็บเป็น null; คำขอจัดซื้อเพิ่มใช้กฎเดียวกัน | `lib/cart.ts` `validateRequisitionHeader` |
| BR-4 | วัสดุซ้ำในใบเดียวไม่ได้ | `requisition.schemas.ts` `createRequisitionSchema.superRefine`; DB: `@@unique([requisitionId, materialId])` ใน `schema.prisma` | `lib/cart.ts` `addToCart` (รวมจำนวนเข้ารายการเดิม) |
| BR-5 | ห้ามเบิกเกิน `available` | `RequisitionsService.create` (ส่วน `insufficient`) ผ่าน `StockService.getStockSummary` | `lib/cart.ts` `addToCart`/`setLineQty`, การ์ดไม่มีปุ่มเพิ่มเมื่อ `available = 0` |
| BR-6 | ตรวจ `available` ล่าสุดใน transaction → 409 ไม่บันทึกอะไร | `RequisitionsService.create`: `stock.runExclusive` + `$transaction` + `AppException.insufficientAvailable` | `ReviewScreen.tsx` ไฮไลต์แถวจาก `error.items` |
| BR-7 | เลข `REQ-YYYYMM-NNNN` รีเซ็ตทุกเดือน | `requisitions/requisition-number.ts` `nextRequisitionNumber` (เรียกใน `create`; `number` เป็น `@unique`) | – |
| BR-8 | ใบเบิก/คำขอจัดซื้อใหม่เป็น `PENDING` | `RequisitionsService.create` (`status: 'PENDING'`), `PurchaseRequestsService.create` | – |
| BR-9 | ผู้เบิกเห็นเฉพาะของตัวเอง | `RequisitionsService.getForUser`/`listMine`, `PurchaseRequestsService.getForUser`/`listMine` (ของคนอื่น → 404), `NotificationsService.list/markRead` (กรอง `userId`) | – |
| BR-10 | คำขอจัดซื้อมี `materialId` หรือ `materialName` | `purchase-request.schemas.ts` `superRefine`; `PurchaseRequestsService.create` | `lib/validation.ts` `validatePurchaseForm` |
| BR-11 | รับทราบ = ตัดยอด; บันทึก `issuedQty` ทุกรายการ 0 ≤ issued ≤ requested | `requisition.rules.ts` `validateAcknowledgeItems`; `RequisitionsService.acknowledge`; ตัดยอดจริงจาก `stock.calc.ts` (`ISSUED_STATUSES`) | หน้าเว็บส่งเท่ากับที่ขอเสมอ (`OfficerRequisitionDetailScreen.tsx`) `validateIssuedQty` ใน `lib/validation.ts` ยังไม่ถูกใช้ในหน้าจอ |
| BR-12 | ยกเลิกได้เฉพาะของตัวเองที่ `PENDING`, ยอดจองคืน | `RequisitionsService.cancel` (ไม่ใช่เจ้าของ → 404) + `assertTransition('cancel')`; `computeStockFigures` ไม่นับ `CANCELLED` | ปุ่มยกเลิกแสดงเฉพาะ `PENDING` (`MyRequisitionDetailScreen.tsx`) |
| BR-13 | จัดเตรียมเสร็จสิ้นได้เฉพาะ `ACKNOWLEDGED` และไม่กระทบยอด | `RequisitionsService.prepare` + `REQUISITION_TRANSITIONS.prepare`; ไม่แตะ item | ปุ่มแสดงเฉพาะ `ACKNOWLEDGED` (`OfficerRequisitionDetailScreen.tsx`) |
| BR-14 | รับเข้า ≥ 1 และวันที่ไม่เป็นอนาคต | `stock-receipt.schemas.ts` (`positiveInt`), `stock-receipts/received-at.ts` `resolveReceivedAt` | `lib/validation.ts` `validateReceiptForm`, `ReceiveModal.tsx` |
| BR-15 | วัสดุในระบบ: จำนวนที่ขอซื้อต้องมากกว่ายอดที่เบิกได้ | `PurchaseRequestsService.create` | `lib/validation.ts` `purchaseStockErrors` |
| BR-16 | ผู้เบิกยกเลิกคำขอจัดซื้อได้เฉพาะ `PENDING` | `PurchaseRequestsService.cancel` | ปุ่มแสดงเฉพาะ `PENDING` (`MyPurchaseRequestDetailScreen.tsx`) |
| BR-D1, D2, D3 | วิธีรับวัสดุ และข้อมูลที่ต้องกรอกเมื่อให้จัดส่ง (วันที่ไม่ใช่อดีต) | `requisition.schemas.ts`, `requisition.rules.ts` `resolveDelivery` | `lib/fulfillment.ts` `validateFulfillment` |
| BR-D4, D5 | รับงานได้คนเดียว / คืนงานได้เฉพาะเจ้าของงานก่อนเริ่มจัดส่ง | `DeliveriesService.accept`, `release` + `transitionRequisition` | `CourierDeliveryDetailScreen.tsx` |
| BR-D6 | เริ่มจัดส่งได้ตั้งแต่วันที่ต้องการรับของ | `DeliveriesService.start` | ปุ่มถูกปิดก่อนถึงวัน |
| BR-D7 | ส่งมอบตามวิธีที่ผู้เบิกเลือก `DROP_OFF` ต้องมีรูป 1 รูป `HAND_OVER` ไม่แนบรูป | `delivery.rules.ts` `validateDeliveryEvidence` | `DeliverForm.tsx`, `deliver-form.ts` |
| BR-D8 | การจัดส่งไม่เปลี่ยนยอด | `stock.calc.ts` `ISSUED_STATUSES` รวมสถานะจัดส่ง | – |
| BR-D9 | ผู้จัดส่งเห็นเฉพาะงานในคิวและงานของตัวเอง | `@Roles('COURIER')` ที่ `/deliveries`; ใบเบิก คลัง รายงาน และคำขอจัดซื้อจำกัด role อื่น | `lib/nav.ts` `isPathAllowed` |
| BR-D10 | ผู้จัดส่งตั้งสถานะพร้อม / ไม่พร้อมรับงาน ไม่พร้อมแล้วรับงานใหม่ไม่ได้ | `DeliveriesService.accept` (409), `CourierAvailabilityService` | `CourierAvailability.tsx`, ปุ่ม "รับงาน" ใน `CourierDeliveryDetailScreen` |
| BR-R1, R2 | ยืนยันการรับครบ 2 ฝ่าย / ตัวกรองใบที่ยังไม่ครบ | `RequisitionsService.confirmReceipt`, `awaitingReceipt` ใน `listAll` | `MyRequisitionDetailScreen`, `OfficerRequisitionDetailScreen`, `OfficerRequisitionsScreen` |
| BR-R3, R4 | 1 รีวิวต่อวัสดุ แก้ได้ เฉพาะวัสดุที่ได้รับจริง | `SupplyReviewsService.save` | `features/supply-reviews/` |
| BR-R5 | เตือนให้รีวิวครั้งเดียวต่อใบ | `SupplyReviewsService.remindInTx` | – |
| BR-R6 | เฉพาะเจ้าหน้าที่เห็นรีวิวของผู้อื่น | `@Roles` ใน `supply-reviews.controller.ts` | `SupplyRating` ใช้เฉพาะหน้าของเจ้าหน้าที่ |
| BR-P1, P2, P4 | แต้มมารับเอง เพดาน และใบเบิกเก่า | `points.rules.ts`, `PointsService.awardPickupInTx` | `PickupPointsNote` ใน `MyRequisitionDetailScreen` |
| BR-P3 | แต้มรีวิวครั้งแรก | `PointsService.awardReviewInTx` | `SupplyReviewDialog` |
| BR-P5 | จัดการของขวัญ | `RewardsService.create/update` | `OfficerRewardsScreen`, `RewardFormDialog` |
| BR-P6, P7 | แลก มอบ ยกเลิก | `RewardsService` | `PointsScreen`, `OfficerRewardsScreen` |
| BR-P8 | คำนวณจากรายการเดินแต้ม เห็นเฉพาะของตนเอง | `PointsService.balance`, `@Roles` ใน `points.controller.ts` | `PointsScreen` |
