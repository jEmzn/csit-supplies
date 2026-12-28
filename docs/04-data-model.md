# 04: Data Model และ Seed Data

BE เป็นเจ้าของส่วนนี้ ชื่อตาราง/field ใช้ตาม [01-domain.md](01-domain.md) ตารางด้านล่างสรุปจาก `server/prisma/schema.prisma` ถ้าไม่ตรงกันให้ยึด schema

## 1. ER Diagram

```mermaid
erDiagram
    User ||--o{ Requisition : "ส่ง (requester)"
    User ||--o{ PurchaseRequest : "แจ้ง (requester)"
    User ||--o{ StockReceipt : "บันทึก (officer)"
    User ||--o{ Notification : "ได้รับ"
    User ||--o{ Requisition : "จัดส่ง (courier)"
    User ||--o{ SupplyReview : "รีวิว (requester)"
    Material ||--o{ SupplyReview : "ถูกรีวิว"
    Requisition ||--o| CourierReview : "รีวิวผู้จัดส่ง"
    User ||--o{ PointTransaction : "ได้/ใช้แต้ม"
    Requisition ||--o| PointTransaction : "แต้มมารับเอง หรือรีวิวผู้จัดส่ง"
    SupplyReview ||--o| PointTransaction : "แต้มรีวิว"
    User ||--o{ RewardRedemption : "แลก"
    Reward ||--o{ RewardRedemption : "ถูกแลก"
    RewardRedemption ||--o{ PointTransaction : "หัก/คืนแต้ม"
    Room ||--o{ Requisition : "ใช้ที่ / ส่งที่ (ถ้าเลือกห้อง)"
    Room ||--o{ PurchaseRequest : "ใช้ที่ (ถ้าเลือกห้อง)"
    Category ||--o{ Material : มี
    Material ||--o| OpeningStock : มี
    Material ||--o| MaterialImage : "รูปที่อัปโหลด"
    Material ||--o{ StockReceipt : รับเข้า
    Material ||--o{ RequisitionItem : ถูกขอเบิก
    Material ||--o{ PurchaseRequest : "ถูกขอซื้อ (ถ้ามีในระบบ)"
    Material ||--o{ PurchaseRequestItem : "ถูกขอซื้อ (รายการที่ 2 เป็นต้นไป)"
    PurchaseRequest ||--o{ PurchaseRequestItem : มีรายการเพิ่ม
    PurchaseRequest |o--o| Requisition : "สร้างใบเบิกให้"
    Requisition ||--|{ RequisitionItem : มีรายการ
    Requisition ||--o{ DeliveryPhoto : รูปหลักฐาน
    Requisition ||--o| RequisitionDocumentSignatures : "ลายเซ็นใน PDF"
```

## 2. ตาราง

### User
| Field | Type | หมายเหตุ |
|---|---|---|
| id | int PK autoincrement | |
| name | string | ชื่อ-นามสกุล |
| email | string unique | ใช้ login |
| passwordHash | string | bcrypt (**ห้ามส่งออกทาง API**) |
| role | enum `REQUESTER` \| `OFFICER` \| `COURIER` \| `HEAD` | 1 บัญชีมีบทบาทเดียว |
| position | string? | ตำแหน่ง |
| requisitionSignature | bytes? | รูปลายเซ็นของเจ้าหน้าที่ ใช้ใน PDF |
| courierAvailable | boolean = false | เฉพาะ `COURIER`: พร้อมรับงานจัดส่งใหม่หรือไม่ (BR-D10) |
| createdAt | datetime | |

### Category
| Field | Type |
|---|---|
| id | int PK |
| name | string unique |

### Room
| Field | Type |
|---|---|
| id | int PK |
| name | string unique |

### Material
| Field | Type | หมายเหตุ |
|---|---|---|
| id | int PK | |
| code | string unique | รหัสวัสดุ |
| name | string | |
| categoryId | int FK → Category | |
| imageUrl | string? | path เช่น `/static/materials/ST-001.jpg` ตอนส่งออก API ให้ต่อ host เป็น URL เต็ม |
| model | string? | รุ่นหรือขนาด |
| unit | string | หน่วยนับ |
| unitPriceSatang | int? | ราคาต่อหน่วยปัจจุบันเป็นสตางค์ (API ส่งเป็นบาทใน `unitPrice`) null = ยังไม่ระบุ รายงานคิดเป็น 0 |
| reorderPoint | int default 5 | จุดสั่งซื้อขั้นต่ำ ยอดคงเหลือไม่เกินค่านี้ = ใกล้หมด |
| archivedAt | datetime? | มีค่า = นำออกจากคลังแล้ว ประวัติเดิมยังอยู่ |

รูปที่เจ้าหน้าที่อัปโหลดอยู่ในตาราง `MaterialImage (materialId PK, content bytes, updatedAt)`

> ไม่มีคอลัมน์ `balance` / `available` เพราะคำนวณทุกครั้ง (ดูข้อ 3)

### Budget (งบประมาณค่าวัสดุ, 1 แถวต่อปีงบและแหล่งเงิน)
| Field | Type | หมายเหตุ |
|---|---|---|
| fiscalYear | int | PK ร่วม · ปี ค.ศ. ที่ปีงบสิ้นสุด เช่น 2027 = ปีงบ 2570 |
| fundSource | enum `STATE_BUDGET` \| `REVENUE` | PK ร่วม |
| amount | float | บาท (ไม่มีแถว = ยังไม่ทราบงบ) |
| updatedAt | datetime | |
| updatedById | int FK → User | หัวหน้าภาควิชาที่ตั้งค่า |

### OpeningStock (ยอดตั้งต้น, 1 แถวต่อวัสดุ)
| Field | Type |
|---|---|
| id | int PK |
| materialId | int FK unique |
| quantity | int (≥ 0) |
| recordedAt | datetime |
| recordedById | int FK → User |

### StockReceipt (การรับเข้า)
| Field | Type |
|---|---|
| id | int PK |
| materialId | int FK |
| quantity | int (≥ 1) |
| receivedAt | datetime |
| note | string? |
| recordedById | int FK → User |
| createdAt | datetime |

### Requisition (ใบเบิก)
| Field | Type | หมายเหตุ |
|---|---|---|
| id | int PK | |
| number | string unique | `REQ-YYYYMM-NNNN` |
| requesterId | int FK → User | |
| type | enum `ROOM_ACTIVITY` \| `OFFICIAL` | |
| roomId | int? FK → Room | ใช้เมื่อ `ROOM_ACTIVITY` + เลือกห้อง |
| otherLocation | string? | ใช้เมื่อ `ROOM_ACTIVITY` + สถานที่อื่น |
| officialTask | string? | ข้อมูลเดิม ระบบไม่ถามแล้ว (ค่าใหม่เป็น null) |
| purpose | string? | |
| fundSource | enum? `STATE_BUDGET` \| `REVENUE` | แหล่งเงิน เลือกตอนรับทราบ (null = ยังไม่รับทราบ หรือใบเก่า) |
| status | enum `PENDING` \| `ACKNOWLEDGED` \| `PREPARED` \| `ASSIGNED` \| `OUT_FOR_DELIVERY` \| `DELIVERED` \| `RECEIVED` \| `CANCELLED` | default `PENDING` |
| requestedAt | datetime | default now |
| acknowledgedAt | datetime? | **= วันที่จ่ายจริง** (ใช้ในรายงานรายเดือน) |
| acknowledgedById | int? FK → User | |
| preparedAt | datetime? | |
| preparedById | int? FK → User | |
| cancelledAt | datetime? | |
| fulfillmentMethod | enum `PICKUP` \| `DELIVERY` | default `PICKUP` |
| deliveryRoomId / deliveryOtherLocation | int? FK → Room / string? | สถานที่จัดส่ง (อย่างใดอย่างหนึ่ง) |
| deliveryDate | string? `YYYY-MM-DD` | วันที่ต้องการรับของ |
| deliverySlot | enum? `MORNING` \| `AFTERNOON` \| `ANY` | |
| handoverMethod | enum? `HAND_OVER` \| `DROP_OFF` | วิธีส่งมอบที่ผู้เบิกเลือก ผู้จัดส่งต้องส่งตามนี้ (BR-D7) |
| deliveryNote | string? | หมายเหตุถึงผู้จัดส่ง |
| courierId | int? FK → User (COURIER) | ผู้รับงาน (ล้างเมื่อคืนงาน) |
| assignedAt / outForDeliveryAt / deliveredAt | datetime? | |
| deliveryResultNote | string? | หมายเหตุจากผู้จัดส่ง (ไม่บังคับ) |
| officerConfirmedAt / officerConfirmedById | datetime? / int? FK → User | เจ้าหน้าที่ยืนยันการรับ (เฉพาะ `PICKUP`) |
| requesterConfirmedAt | datetime? | ผู้เบิกยืนยันการรับ (เฉพาะ `PICKUP`) |
| receivedAt | datetime? | เวลาที่ยืนยันครบทั้ง 2 ฝ่าย = เวลาที่เป็น `RECEIVED` |
| pointsEligible | bool | default false · API ตั้ง `true` ให้ใบที่สร้างหลังมีระบบแต้ม (BR-P4) |
| pickupPointsResult | enum? `AWARDED` \| `DAILY_CAP` \| `MONTHLY_CAP` \| `NOTHING_ISSUED` \| `BEFORE_START` | ผลการให้แต้มมารับเอง |

ฟิลด์จัดส่งทั้งหมดเป็น null เมื่อ `PICKUP` · ตาราง `DeliveryPhoto (id, requisitionId, content BLOB webp, mimeType, createdAt)` เก็บรูปหลักฐาน 1 รูป (เฉพาะใบที่เลือก `DROP_OFF`)

ลายเซ็นใน PDF ใช้อีก 2 ตาราง
- `RequisitionApprover (id, name, signatureImage)`: ผู้อนุมัติที่ตั้งไว้ตอนนี้
- `RequisitionDocumentSignatures (requisitionId PK, approverName, approverSignatureImage, officerName, officerSignatureImage)`: ชื่อและลายเซ็นที่ใช้กับเอกสารของใบเบิกใบนั้น

รายละเอียดการตัดสินใจและทางเลือก: `docs/diagrams/usecase(Delivery)/delivery-implementation.md`

`location` ใน API คำนวณตอนส่งออก: `room.name` ?? `otherLocation` ?? `""` (OFFICIAL)

### RequisitionItem
| Field | Type | หมายเหตุ |
|---|---|---|
| id | int PK | |
| requisitionId | int FK | |
| materialId | int FK | unique ร่วมกับ (requisitionId, materialId) |
| requestedQty | int (≥ 1) | |
| issuedQty | int? (≥ 0) | **จำนวนที่จ่ายจริง** บันทึกตอนรับทราบ, `null` = ยังไม่รับทราบ |

> ไม่มีตาราง Issuance แยก เพราะการจ่ายเกิดครั้งเดียวตอนรับทราบ (`issuedQty` + `Requisition.acknowledgedAt` เก็บข้อมูลการจ่ายครบตามอภิธานศัพท์: เลขที่ใบเบิก, วันที่จ่าย, ผู้เบิก, รายการ, จำนวนจ่ายจริง, เจ้าหน้าที่ผู้จ่าย)

### PurchaseRequest (คำขอจัดซื้อเพิ่ม)
| Field | Type | หมายเหตุ |
|---|---|---|
| id | int PK | |
| requesterId | int FK → User | |
| materialId | int? FK → Material | null = วัสดุที่ไม่มีในระบบ |
| materialName | string | ถ้ามี materialId ให้คัดลอกชื่อจาก Material ตอนสร้าง |
| spec | string? | |
| unit | string? | |
| quantity | int (≥ 1) | |
| reason | string | |
| neededDate | string `YYYY-MM-DD` | |
| requisitionType | enum? `ROOM_ACTIVITY` \| `OFFICIAL` | ใช้สร้างใบเบิกอัตโนมัติ · null = คำขอเก่า ไม่สร้างใบเบิก |
| roomId / otherLocation | int? FK → Room / string? | สถานที่ใช้งาน กฎเดียวกับใบเบิก (BR-3) |
| officialTask | string? | ข้อมูลเดิม ไม่ใช้แล้ว |
| requisitionId | int? FK unique → Requisition | ใบเบิกที่ระบบสร้างให้ |
| status | enum `PENDING` \| `IN_PROGRESS` \| `DONE` \| `CANCELLED` | default `PENDING` |
| createdAt | datetime | |
| startedAt | datetime? | |
| startedById | int? FK → User | |
| completedAt | datetime? | |
| completedById | int? FK → User | |
| cancelledAt | datetime? | |

วัสดุรายการแรกอยู่ในแถว `PurchaseRequest` เอง รายการที่ 2 เป็นต้นไปอยู่ในตาราง `PurchaseRequestItem (id, purchaseRequestId, materialId?, materialName, spec?, unit?, quantity)`

### SupplyReview (รีวิววัสดุ)
| Field | Type | หมายเหตุ |
|---|---|---|
| id | int PK | |
| reviewerId | int FK → User | unique ร่วมกับ materialId (1 คนต่อ 1 วัสดุ มี 1 รีวิว) |
| materialId | int FK → Material | มี index |
| rating | int 1–5 | |
| comment | string? | ไม่เกิน 500 ตัวอักษร |
| createdAt / updatedAt | datetime | |

ดาวเฉลี่ยคำนวณตอนอ่าน ไม่เก็บในตาราง

### CourierReview (รีวิวผู้จัดส่ง)

| Field | Type | หมายเหตุ |
|---|---|---|
| id | int PK | |
| requisitionId | int FK → Requisition | unique (1 ใบเบิกมี 1 รีวิว) |
| rating | int | 1–5 |
| comment | string? | ไม่เกิน 500 ตัวอักษร |
| createdAt / updatedAt | datetime | |

ไม่เก็บผู้รีวิวและผู้จัดส่งซ้ำ เพราะหาได้จาก `Requisition.requesterId` และ `Requisition.courierId`

### PointTransaction (รายการเดินแต้ม)
| Field | Type | หมายเหตุ |
|---|---|---|
| id | int PK | |
| userId | int FK → User | |
| type | enum `PICKUP` \| `SUPPLY_REVIEW` \| `REDEMPTION` \| `REDEMPTION_REFUND` | |
| amount | int | บวก = ได้หรือคืน ลบ = ใช้ |
| pickupDay | string? `YYYY-MM-DD` (เวลาไทย) | เฉพาะ `PICKUP` · unique ร่วมกับ userId (วันละ 1 ครั้ง) |
| requisitionId | int? FK → Requisition | unique (1 ใบให้แต้มครั้งเดียว: `PICKUP` หรือ `COURIER_REVIEW`) |
| supplyReviewId | int? FK → SupplyReview | unique (1 รีวิวให้แต้มครั้งเดียว) |
| redemptionId | int? FK → RewardRedemption | unique ร่วมกับ type (หักและคืนได้อย่างละครั้ง) |
| createdAt | datetime | |

แต้มคงเหลือ = `SUM(amount)` ของผู้ใช้ ไม่เก็บในตาราง

### Reward (ของขวัญ)
| Field | Type | หมายเหตุ |
|---|---|---|
| id | int PK | |
| name / description | string / string? | ไม่เกิน 100 / 300 ตัวอักษร |
| pointCost | int | CHECK > 0 |
| stock | int | จำนวนที่ยังแลกได้ (หักชิ้นที่จองแล้ว) CHECK ≥ 0 |
| isActive | bool | false = ปิดให้แลก |
| createdAt / updatedAt | datetime | |

### RewardRedemption (การแลกของขวัญ)
| Field | Type | หมายเหตุ |
|---|---|---|
| id | int PK | |
| userId / rewardId | int FK | ผู้แลก / ของขวัญ |
| rewardName / pointsSpent | string / int | ชื่อและแต้ม ณ เวลาที่แลก |
| status | enum `PENDING` \| `HANDED_OVER` \| `CANCELLED` | default `PENDING` |
| createdAt | datetime | |
| handedOverAt / handedOverById | datetime? / int? FK → User | |
| cancelledAt / cancelledById | datetime? / int? FK → User | ผู้เบิกหรือเจ้าหน้าที่ |

### Notification
| Field | Type | หมายเหตุ |
|---|---|---|
| id | int PK | |
| userId | int FK → User | ผู้รับ |
| type | enum (17 ค่า ตาม [01](01-domain.md#notificationtype)) | |
| message | string | สร้างตอน insert (รูปแบบอยู่ใน [03](03-api-contract.md#get-notifications)) |
| refType | enum `REQUISITION` \| `PURCHASE_REQUEST` \| `REDEMPTION` | |
| refId | int | |
| isRead | bool | default false |
| createdAt | datetime | |

"แจ้งเจ้าหน้าที่ทุกคน" = insert 1 แถวต่อผู้ใช้ที่ role = `OFFICER` 1 คน ("แจ้งผู้จัดส่งทุกคน" ทำแบบเดียวกันกับ `COURIER`)

## 3. การคำนวณ (BE)

```
opening   = COALESCE(OpeningStock.quantity, 0)
received  = SUM(StockReceipt.quantity)
issued    = SUM(RequisitionItem.issuedQty)    WHERE Requisition.status IN ('ACKNOWLEDGED','PREPARED','ASSIGNED','OUT_FOR_DELIVERY','DELIVERED','RECEIVED')
balance   = opening + received - issued

reserved  = SUM(RequisitionItem.requestedQty) WHERE Requisition.status = 'PENDING'
available = balance - reserved
```
- คำนวณใน JS ที่ฟังก์ชันเดียวคือ `StockService.getStockSummary(materialIds?)` แล้วใช้ร่วมกันทุก endpoint
- **ตอน `POST /requisitions`** ต้องคำนวณ available และ insert อยู่ใน `prisma.$transaction` เดียวกัน และต่อคิวด้วย `StockService.runExclusive` เพื่อไม่ให้เกิดการจองซ้อน
- **ตอน acknowledge / cancel / prepare และทุก action ของการจัดส่ง** ให้ update แบบมีเงื่อนไขสถานะ (`updateMany({ where: { id, status: 'PENDING' } })` แล้วเช็คว่า count = 1) เพื่อกันกรณีสองคนกดพร้อมกัน ถ้า count = 0 ให้ตอบ 409
- **เลขที่ใบเบิก**: ภายใน transaction เดียวกัน หาเลขลำดับล่าสุดของเดือนนั้น (`number LIKE 'REQ-202612-%'`) แล้ว +1 · มี unique constraint กันซ้ำอีกชั้น

## 4. Seed Data

วันที่ demo อ้างอิง **ธันวาคม 2026** (ธ.ค. 2569) · รหัสผ่านทุกบัญชี: `demo1234`

### 4.1 ผู้ใช้
| id | name | email | role | position |
|---|---|---|---|---|
| 1 | อ.สมชาย ใจดี | requester1@demo.local | REQUESTER | อาจารย์ |
| 2 | อ.สมหญิง รักเรียน | requester2@demo.local | REQUESTER | อาจารย์ |
| 3 | คุณมานี มีของ | officer@demo.local | OFFICER | เจ้าหน้าที่พัสดุ |
| 4 | คุณสมศักดิ์ ส่งไว | courier1@demo.local | COURIER | ผู้จัดส่งวัสดุ |
| 5 | คุณวันดี ถึงที่ | courier2@demo.local | COURIER | ผู้จัดส่งวัสดุ |
| 6 | ผศ.ดร.วิชัย นำทีม | head@demo.local | HEAD | หัวหน้าภาควิชา |

### 4.2 หมวดหมู่ และห้อง
- หมวดหมู่: 1 เครื่องเขียน · 2 กระดาษ · 3 อุปกรณ์คอมพิวเตอร์และไฟฟ้า · 4 วัสดุงานบ้านงานครัว
- ห้อง: 1 SC2-201 · 2 SC2-202 · 3 SC2-305 · 4 SC2-306 · 5 SC2-401 (ห้องปฏิบัติการคอมพิวเตอร์) · 6 ห้องประชุมภาควิชา

> รายชื่อห้องเป็นตัวอย่าง ทีมควรเปลี่ยนเป็นห้องจริงของภาควิชาก่อน demo

### 4.3 วัสดุ และยอด (ยอดตั้งต้นบันทึกวันที่ 2026-09-01 ทุกรายการ)
| id | code | name | cat | model | unit | ตั้งต้น | รับเข้า | จ่ายจริง | **balance** | จอง (PENDING) | **available** |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | ST-001 | ปากกาไวท์บอร์ด สีน้ำเงิน | 1 | Pilot WBMK-M | ด้าม | 40 | 0 | 4 (ต.ค.) + 6 (พ.ย.) | **30** | 2 | **28** |
| 2 | ST-002 | ปากกาไวท์บอร์ด สีแดง | 1 | Pilot WBMK-M | ด้าม | 20 | 0 | 0 | 20 | 0 | 20 |
| 3 | PP-001 | กระดาษ A4 80 แกรม | 2 | Double A | รีม | 20 | 10 (15 ก.ย.) | 12 (ต.ค.) + 18 (พ.ย.) | **0** | 0 | **0** ← demo "หมด" |
| 4 | ST-004 | แปรงลบกระดานไวท์บอร์ด | 1 | – | อัน | 10 | 0 | 2 (ต.ค.) | 8 | 0 | 8 |
| 5 | ST-005 | ปากกาลูกลื่น สีน้ำเงิน | 1 | 0.5 มม. | ด้าม | 100 | 0 | 0 | 100 | 0 | 100 |
| 6 | ST-006 | แฟ้มสันกว้าง | 1 | 3 นิ้ว | เล่ม | 15 | 0 | 0 | 15 | 0 | 15 |
| 7 | PP-002 | กระดาษ A3 80 แกรม | 2 | – | รีม | 5 | 0 | 0 | 5 | 0 | 5 |
| 8 | PP-003 | กระดาษโน้ตกาว | 2 | 3x3 นิ้ว | แพ็ก | 12 | 0 | 0 | 12 | 0 | 12 |
| 9 | PP-004 | ซองน้ำตาล A4 | 2 | – | ซอง | 50 | 0 | 0 | 50 | 0 | 50 |
| 10 | IT-001 | ถ่าน AA | 3 | Alkaline | ก้อน | 24 | 0 | 0 | 24 | 0 | 24 |
| 11 | IT-002 | ถ่าน AAA | 3 | Alkaline | ก้อน | 24 | 0 | 0 | 24 | 0 | 24 |
| 12 | IT-003 | แฟลชไดรฟ์ | 3 | 32 GB | อัน | 3 | 0 | 2 (พ.ย.) | **1** | 0 | **1** ← demo แย่งกันเบิก |
| 13 | IT-004 | ปลั๊กพ่วง | 3 | 4 ช่อง 3 เมตร | อัน | 4 | 0 | 0 | 4 | 0 | 4 |
| 14 | CL-001 | กระดาษชำระม้วนใหญ่ | 4 | – | ม้วน | 30 | 0 | 5 (พ.ย.) | 25 | 0 | 25 |
| 15 | CL-002 | น้ำยาทำความสะอาดอเนกประสงค์ | 4 | 1 ลิตร | ขวด | 6 | 0 | 0 | 6 | 0 | 6 |

รูปตัวอย่าง: ไฟล์ `{code}.jpg` ใน `server/static/materials/` · วัสดุที่ไม่มีรูปได้ `imageUrl = null` (FE แสดง placeholder)

### 4.4 ใบเบิก
| id | number | ผู้เบิก | type | ห้อง / สถานที่อื่น | requestedAt | status | รายการ (ขอ → จ่าย) | acknowledgedAt | preparedAt |
|---|---|---|---|---|---|---|---|---|---|
| 1 | REQ-202610-0001 | 1 | ROOM_ACTIVITY | ห้อง 1 (SC2-201) | 2026-10-05 09:00 | PREPARED | ST-001 4→4, PP-001 12→12 | 2026-10-06 10:00 | 2026-10-06 14:00 |
| 2 | REQ-202610-0002 | 2 | OFFICIAL | – | 2026-10-20 14:00 | PREPARED | ST-004 2→2 | 2026-10-21 09:30 | 2026-10-21 11:00 |
| 3 | REQ-202611-0001 | 1 | OFFICIAL | – | 2026-11-03 08:45 | PREPARED | IT-003 2→2 | 2026-11-04 11:00 | 2026-11-04 15:00 |
| 4 | REQ-202611-0002 | 2 | ROOM_ACTIVITY | ห้อง 3 (SC2-305) | 2026-11-13 10:00 | PREPARED | ST-001 6→6, PP-001 18→18 | 2026-11-14 13:00 | 2026-11-14 16:00 |
| 5 | REQ-202611-0003 | 1 | ROOM_ACTIVITY | สถานที่อื่น: ลานกิจกรรมหน้าคณะวิทยาศาสตร์ (งานวันวิทยาศาสตร์) | 2026-11-20 09:00 | PREPARED | CL-001 5→5 | 2026-11-21 10:00 | 2026-11-21 13:00 |
| 6 | REQ-202612-0001 | 2 | ROOM_ACTIVITY | ห้อง 3 (SC2-305) | 2026-12-02 09:15 | **PENDING** | ST-001 2→(null) | – | – |

ทุกใบเป็นแบบมารับเอง (`PICKUP`) seed ไม่มีใบเบิกแบบให้จัดส่ง ต้องสร้างเองระหว่าง demo

ผลที่ได้:
- ใบเบิกที่ส่งระหว่าง demo จะได้เลข `REQ-202612-0002` เป็นต้นไป (id 7+)
- ใบ id 6 ใช้ demo การรับทราบได้ทันที (หรือให้ requester2 ลองยกเลิก)
- **รายงานรายเดือน:**
  - ก.ย. 2026: มียอดรับเข้า (ตั้งต้น + PP-001 10) แต่ **ไม่มีรายการเบิก** → "ไม่พบใบเบิกวัสดุที่จ่ายแล้วในเดือนที่เลือก"
  - ต.ค. 2026: ใบ 1, 2 · พ.ย. 2026: ใบ 3, 4, 5
  - ธ.ค. 2026: **ก่อน demo ว่าง** (ข้อความเดียวกัน) → หลังเจ้าหน้าที่กดรับทราบระหว่าง demo จะมีรายการขึ้นมา (ใช้โชว์ว่าระบบเชื่อมกัน)

### 4.5 คำขอจัดซื้อ
| id | ผู้แจ้ง | material | quantity | reason | neededDate | status | createdAt |
|---|---|---|---|---|---|---|---|
| 1 | 2 | (ไม่มีในระบบ) ปากกาไวท์บอร์ด สีดำ, unit "ด้าม" | 12 | ใช้สอนวิชาปฏิบัติการ | 2026-11-30 | DONE (completedAt 2026-11-25, by 3) | 2026-11-20 |
| 2 | 1 | id 3 กระดาษ A4 80 แกรม | 20 | กระดาษหมด ต้องใช้พิมพ์ข้อสอบ | 2026-12-15 | PENDING | 2026-12-01 10:00 |

คำขอ 2 ระบุการใช้งานเป็น `ROOM_ACTIVITY` ห้อง 1 (SC2-201) เมื่อปิดคำขอระบบจะสร้างใบเบิกให้ ส่วนคำขอ 1 ไม่มีข้อมูลนี้ จึงไม่มีใบเบิก

### 4.6 การแจ้งเตือน
| userId | type | refType / refId | isRead |
|---|---|---|---|
| 3 | NEW_REQUISITION | REQUISITION / 6 | false |
| 3 | NEW_PURCHASE_REQUEST | PURCHASE_REQUEST / 2 | false |
| 2 | PURCHASE_REQUEST_DONE | PURCHASE_REQUEST / 1 | true |

### 4.7 ของขวัญ
สมุดโน้ต A5 (100 แต้ม 20 ชิ้น) · แก้วน้ำเก็บอุณหภูมิ (300 แต้ม 10 ชิ้น) · ร่มพับ (400 แต้ม 8 ชิ้น) · กระเป๋าผ้า (200 แต้ม 15 ชิ้น) ทุกคนเริ่มที่ 0 แต้ม และใบเบิกใน seed นับเป็นใบเก่า (BR-P4)

### 4.8 รีเซ็ตข้อมูลก่อน demo
รัน `npm run db:reset` ใน `server/` ก่อน demo ทุกรอบ คำสั่งนี้ปรับโครงสร้างฐานข้อมูลให้เป็นรุ่นล่าสุดแล้ว seed ใหม่ (**ล้างข้อมูลทุกตาราง**)

> **หมายเหตุ:** ID และตัวเลขในตัวอย่างของ `openapi.yaml` ใช้เพื่อประกอบคำอธิบาย อาจไม่ตรงกับ seed ทุกตัว ให้ยึดตารางในไฟล์นี้
