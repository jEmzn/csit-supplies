# ที่มาของฐานข้อมูล: จากเอกสาร สู่ 1NF, 2NF และ 3NF

ระบบเบิกวัสดุ CSIT · จัดทำ 29 ธ.ค. 2569 · ใช้คู่กับภาพ `er-1nf`, `er-2nf`, `er-3nf`, `er-current` (มีทั้ง `.drawio` และ `.pdf`)

## 1. สรุป

| ขั้น | ตาราง | คอลัมน์ที่เก็บ | ขึ้นกับบางส่วนของคีย์ | ขึ้นกับคอลัมน์ที่ไม่ใช่คีย์ |
|---|---|---|---|---|
| 1NF | 13 | 178 | 69 | 18 |
| 2NF | 15 | 173 | 0 | 30 |
| 3NF | 21 | 153 | 0 | 0 |

- **ระบบที่ใช้จริงมี 22 ตาราง 174 คอลัมน์** ใกล้เคียง 3NF แต่ยังไม่ตรงทุกจุด รายการอยู่ในข้อ 8
- รอบนี้ทำเฉพาะเอกสารและภาพ **ไม่ได้แก้โค้ดหรือฐานข้อมูล**
- มี 1 ข้อที่เอกสารยังไม่ได้ระบุ และต้องให้เจ้าของงานยืนยัน อยู่ในข้อ 9

ในระบบจริงมีตารางครบอยู่แล้ว ขั้น 1NF และ 2NF ในเอกสารนี้จึงเป็นการ **คิดย้อนกลับ** จากเอกสารและหน้าจอของระบบ ไม่ใช่ประวัติว่าทีมเคยออกแบบตามลำดับนี้

## 2. หลักที่ใช้ตัดสิน

| เรื่อง | หลัก | อ้างอิง |
|---|---|---|
| เป้าหมาย | ลดข้อมูลซ้ำ และลดปัญหาตอนเพิ่ม ลบ แก้ไข | [1] น. 178 |
| ทำถึงขั้นไหน | 3NF เพียงพอสำหรับงานทั่วไป | [1] น. 187 |
| 1NF | กำจัดกลุ่มข้อมูลซ้ำ แต่ละช่องมีค่าเดียว และกำหนดคีย์หลัก | [1] น. 188–190 (คีย์หลัก น. 206) |
| 2NF | ผ่าน 1NF และไม่มีคอลัมน์ที่ขึ้นกับบางส่วนของคีย์หลัก ตารางที่คีย์มีคอลัมน์เดียวจึงผ่านทันที | [1] น. 188, 191–192; [2] ข้อ 3.1 |
| 3NF | ผ่าน 2NF และคอลัมน์ที่ไม่ใช่คีย์ไม่ขึ้นกับคอลัมน์ที่ไม่ใช่คีย์ด้วยกัน | [1] น. 188, 199; [2] ข้อ 3.2 |
| คีย์หลัก | ไม่ซ้ำ ใช้คอลัมน์น้อยที่สุด และห้ามว่าง | [1] น. 69, 74 |
| ค่าที่คำนวณได้ | เป็น derived attribute แสดงด้วยเส้นประ **การไม่เก็บเป็นการเลือกของผู้จัดทำ** ดูใต้ตาราง | [1] น. 98 (เฉพาะนิยามและเส้นประ) |

**เรื่องค่าที่คำนวณได้:** ตำราไม่ได้ห้ามเก็บ น. 98 บอกว่าคำนวณแล้วบันทึกไว้ก็ได้ และตัวอย่างใบแจ้งหนี้ที่ผ่าน 3NF แล้วยังเก็บรวมเงินกับภาษี (น. 206–207) ในภาพ 3NF ผมเลือกไม่เก็บ เพื่อให้เห็นว่าข้อมูลใดเป็นต้นทาง ระบบจริงที่เก็บ `status` จึง **ไม่ผิดตามตำรา**

**สัญลักษณ์ในภาพ:** กล่องตารางกับเส้น Crow's Foot ตำรา [1] น. 85 แสดงไว้ทั้งแบบ Chen และ Crow's Foot ส่วนวงกลมที่แปลว่า "ไม่มีก็ได้" ไม่มีในภาพของตำรา ผมเพิ่มเองให้ตรงกับ ER เดิมใน `docs/04-data-model.md` เพื่อให้เห็นว่าความสัมพันธ์ไหนไม่บังคับ

## 3. จุดเริ่มต้น: เอกสารที่ยังไม่ normalize (UNF)

ตำราเริ่มจากเอกสารจริง เช่น ใบแจ้งหนี้ ([1] น. 205–207) ที่นี่จึงเริ่มจากเอกสารและหน้าจอที่ระบบมี

| รหัส | เอกสาร | หลักฐานในระบบ | กลุ่มข้อมูลซ้ำใน 1 เอกสาร | ตาราง 1NF |
|---|---|---|---|---|
| D1 | ใบเบิกวัสดุ | PDF ใบเบิก (`requisition-pdf.ts`), docs/04 หัวข้อ Requisition | **รายการวัสดุ** และ **ผู้เซ็น** | `RequisitionForm`, `RequisitionSignForm` |
| D2 | คำขอจัดซื้อเพิ่ม | docs/04 หัวข้อ PurchaseRequest | **รายการวัสดุ** | `PurchaseRequestForm` |
| D3 | ทะเบียนวัสดุ | หน้าคลังวัสดุ (S-10) | ไม่มี | `MaterialRegister` |
| D4 | บันทึกการรับเข้า | docs/04 หัวข้อ StockReceipt | ไม่มี | `StockReceiptForm` |
| D5 | รีวิววัสดุ | BR-R3 | ไม่มี | `SupplyReviewForm` |
| D6 | รายการเดินแต้ม | BR-P8 | ไม่มี | `PointStatement` |
| D7 | รายการแลกของขวัญ | BR-P6, BR-P7 | ไม่มี | `RedemptionForm` |
| D8 | ทะเบียนของขวัญ | BR-P5 | ไม่มี | `RewardRegister` |
| D9 | งบประมาณ | docs/04 หัวข้อ Budget | ไม่มี (1 แถวต่อแหล่งเงิน) | `BudgetForm` |
| D10 | การแจ้งเตือน | docs/04 หัวข้อ Notification | ไม่มี | `NotificationList` |
| D11 | บัญชีผู้ใช้ | docs/04 หัวข้อ User | ไม่มี | `UserRegister` |
| D12 | ผู้อนุมัติในเอกสาร | docs/04 หัวข้อ Requisition | ไม่มี | `ApproverSetting` |

ตัวอย่างใบเบิก `REQ-202611-0002` ก่อน normalize (ข้อมูลตัวอย่างในระบบ): ช่องรายการวัสดุมี 2 ค่าใน 1 ใบ

| เลขที่ | ผู้เบิก | ห้อง | รายการวัสดุ | จำนวนจ่าย |
|---|---|---|---|---|
| REQ-202611-0002 | อ.สมหญิง รักเรียน | SC2-305 | ปากกาไวท์บอร์ด สีน้ำเงิน, กระดาษ A4 80 แกรม | 6, 18 |

## 4. ขั้นที่ 1: 1NF

**ทำอะไร:** แยกรายการที่ซ้ำให้เป็นคนละแถว แล้วกำหนดคีย์หลัก ทำเป็นตารางแบนต่อเอกสารแบบตาราง 7.14 ของตำรา ([1] น. 189–190)

| requisitionId | materialId | number | requesterName | roomName | materialName | issuedQty |
|---|---|---|---|---|---|---|
| 4 | 1 | REQ-202611-0002 | อ.สมหญิง รักเรียน | SC2-305 | ปากกาไวท์บอร์ด สีน้ำเงิน | 6 |
| 4 | 3 | REQ-202611-0002 | อ.สมหญิง รักเรียน | SC2-305 | กระดาษ A4 80 แกรม | 18 |

ทุกช่องมีค่าเดียวแล้ว แต่เลขที่ ชื่อผู้เบิก และห้องซ้ำกันทุกแถว

### การตัดสินใจในขั้นนี้

| ตัดสินใจ | เหตุผล | อ้างอิง |
|---|---|---|
| คีย์ของ `RequisitionForm` = `requisitionId` + `materialId` | ใบหนึ่งมีวัสดุแต่ละชนิดได้แถวเดียว สองตัวนี้จึงระบุแถวได้พอดี | [1] น. 69–71; unique ใน `schema.prisma` |
| แยกผู้เซ็นเป็น `RequisitionSignForm` ไม่รวมกับรายการวัสดุ | ผู้เซ็นไม่เกี่ยวกับวัสดุ ถ้ารวมกัน ใบที่มี 2 วัสดุ 3 ผู้เซ็นจะกลายเป็น 6 แถวและดูเหมือนว่าผู้เซ็นเซ็นรายวัสดุ | [1] น. 189, 206; [2] ข้อ 4.1 |
| คีย์ของ `PurchaseRequestForm` = `purchaseRequestId` + `lineNo` | วัสดุนอกระบบไม่มี `materialId` และคีย์หลักห้ามว่าง จึงใช้ลำดับรายการ | [1] น. 74, 89–90; BR-10 |
| ใส่ชื่อคู่กับรหัสไว้ก่อน เช่น `roomId`, `roomName` | ให้ตรงกับที่เห็นบนเอกสาร แล้วค่อยตัดในขั้น 2NF และ 3NF · ตำรามีทั้งแบบตารางแบน (น. 190) และแบบแยกกลุ่มตั้งแต่ 1NF (น. 206) เจ้าของงานเลือกแบบตารางแบน | [1] น. 190 |
| ใบเบิกยังเป็นคีย์นอกจริงไม่ได้ (เส้นประในภาพ) | `requisitionId` ซ้ำหลายแถวใน `RequisitionForm` คีย์นอกต้องชี้ค่าที่ไม่ซ้ำ | [1] น. 70–71 |

### ปัญหาที่ยังเหลือ

ตำราเรียกว่าความผิดปกติจากการเพิ่ม ลบ และแก้ไขข้อมูล ([1] น. 178, 180)

- **แก้ไข:** ผู้เบิกเปลี่ยนชื่อ ต้องแก้ทุกแถวของทุกใบ
- **เพิ่ม:** เพิ่มห้องใหม่ไม่ได้จนกว่าจะมีใบเบิกที่ใช้ห้องนั้น
- **ลบ:** ลบใบเบิกใบเดียวที่ใช้ห้องหนึ่ง ชื่อห้องนั้นหายไปด้วย

## 5. ขั้นที่ 2: 2NF

**ทำอะไร:** ดูเฉพาะตารางที่คีย์มีหลายคอลัมน์ แล้วย้ายคอลัมน์ที่ขึ้นกับคีย์แค่บางส่วนออก ([1] น. 191–192)

การขึ้นต่อกันบางส่วนที่พบ (สีส้มใน `er-1nf`)

| ตาราง 1NF | ขึ้นกับ | คอลัมน์ที่ต้องย้าย |
|---|---|---|
| `RequisitionForm` | `requisitionId` | `number`, `type`, `purpose`, `requesterId`, `requesterName`, `requestedAt`, `roomId`, `roomName`, `otherLocation`, `fundSource`, `acknowledgedAt`, `acknowledgedById`, `acknowledgedByName`, `preparedAt`, `preparedById`, `preparedByName`, `cancelledAt`, `fulfillmentMethod`, `deliveryRoomId`, `deliveryRoomName`, `deliveryOtherLocation`, `deliveryDate`, `deliverySlot`, `handoverMethod`, `deliveryNote`, `courierId`, `courierName`, `assignedAt`, `outForDeliveryAt`, `deliveredAt`, `deliveryResultNote`, `photoContent`, `photoMimeType`, `photoCreatedAt`, `officerConfirmedAt`, `officerConfirmedById`, `officerConfirmedByName`, `requesterConfirmedAt`, `pointsEligible`, `pickupPointsResult`, `courierRating`, `courierComment`, `courierReviewCreatedAt`, `courierReviewUpdatedAt` |
| `RequisitionForm` | `materialId` | `materialCode`, `materialName`, `model`, `unit` |
| `PurchaseRequestForm` | `purchaseRequestId` | `requesterId`, `requesterName`, `reason`, `neededDate`, `requisitionType`, `roomId`, `roomName`, `otherLocation`, `createdAt`, `startedAt`, `startedById`, `startedByName`, `completedAt`, `completedById`, `completedByName`, `cancelledAt`, `requisitionId`, `requisitionNumber` |
| `SupplyReviewForm` | `reviewerId` | `reviewerName` |
| `SupplyReviewForm` | `materialId` | `materialCode`, `materialName` |

ชื่อที่มาคู่กับรหัส เช่น `requesterName` ขึ้นกับ `requisitionId` ผ่าน `requesterId` ขั้นนี้ย้ายไปกับหัวเอกสารก่อน แล้วขั้น 3NF จึงตัดออกอีกครั้ง

### ผลที่ได้

| จาก 1NF | เป็น 2NF | เหตุผล |
|---|---|---|
| `RequisitionForm` | `Requisition`, `RequisitionItem` และข้อมูลวัสดุไปอยู่ `Material` | หัวใบขึ้นกับใบ ข้อมูลวัสดุขึ้นกับวัสดุ เหลือจำนวนที่ขึ้นกับทั้งคู่ |
| `PurchaseRequestForm` | `PurchaseRequest`, `PurchaseRequestItem` | หัวคำขอขึ้นกับคำขออย่างเดียว |
| `SupplyReviewForm` | `SupplyReview` ชื่อคนไป `User` ชื่อวัสดุไป `Material` | ดาวและความเห็นขึ้นกับทั้งคนและวัสดุ |
| `RequisitionSignForm`, `BudgetForm` | `RequisitionSignature`, `Budget` | คีย์ร่วม แต่ไม่มีคอลัมน์ที่ขึ้นกับบางส่วน |
| ตารางที่คีย์มีคอลัมน์เดียว 8 ตาราง | เปลี่ยนเฉพาะชื่อตาราง | ไม่มีบางส่วนของคีย์ให้ขึ้นต่อ |

ข้อสังเกตเรื่อง `number`: เลขที่ใบเบิกไม่ซ้ำ จึงใช้แทน `requisitionId` ได้ ตามนิยามทั่วไปที่ดูทุกคีย์คู่แข่งจะไม่นับ `number` เป็น partial แต่ตำรานิยามจากคีย์หลักที่เลือก ([1] น. 191) จึงนับ ผลลัพธ์เหมือนกัน คือ `number` ไปอยู่ใน `Requisition`

## 6. ขั้นที่ 3: 3NF

**ทำอะไร:** ย้ายคอลัมน์ที่ขึ้นกับคอลัมน์ที่ไม่ใช่คีย์ออก แล้วเหลือรหัสไว้เชื่อม ([1] น. 199–203)

การขึ้นต่อกันแบบส่งต่อที่พบ (สีฟ้าใน `er-2nf`)

| ตาราง 2NF | ขึ้นกับ | คอลัมน์ที่ต้องย้าย |
|---|---|---|
| `Requisition` | `requesterId` | `requesterName` |
| `Requisition` | `roomId` | `roomName` |
| `Requisition` | `acknowledgedById` | `acknowledgedByName` |
| `Requisition` | `preparedById` | `preparedByName` |
| `Requisition` | `deliveryRoomId` | `deliveryRoomName` |
| `Requisition` | `courierId` | `courierName` |
| `Requisition` | `officerConfirmedById` | `officerConfirmedByName` |
| `PurchaseRequest` | `requesterId` | `requesterName` |
| `PurchaseRequest` | `roomId` | `roomName` |
| `PurchaseRequest` | `startedById` | `startedByName` |
| `PurchaseRequest` | `completedById` | `completedByName` |
| `PurchaseRequest` | `requisitionId` | `requisitionNumber` |
| `PurchaseRequestItem` | `materialId` | `materialName`, `unit` |
| `Material` | `categoryId` | `categoryName` |
| `Material` | `openingRecordedById` | `openingRecordedByName` |
| `StockReceipt` | `materialId` | `materialCode`, `materialName`, `unit` |
| `StockReceipt` | `recordedById` | `recordedByName` |
| `PointTransaction` | `userId` | `userName` |
| `PointTransaction` | `requisitionId` | `requisitionNumber`, `userId` |
| `PointTransaction` | `supplyReviewId` | `reviewMaterialName`, `userId` |
| `PointTransaction` | `redemptionId` | `rewardName`, `userId` |
| `RewardRedemption` | `userId` | `userName` |
| `RewardRedemption` | `handedOverById` | `handedOverByName` |
| `RewardRedemption` | `cancelledById` | `cancelledByName` |
| `Budget` | `updatedById` | `updatedByName` |
| `Notification` | `type` | `refType` |

### ผลที่ได้

- **จาก 15 เป็น 21 ตาราง:** 2 ตารางมาจากกฎ 3NF อีก 4 ตาราง (`DeliveryPhoto`, `CourierReview`, `MaterialImage`, `OpeningStock`) เป็นการแยก 1:1 ที่ไม่เกี่ยวกับกฎ NF เหตุผลอยู่ในข้อ 7
- **ตารางใหม่จากกฎ 3NF:** `Room` และ `Category` ตอนนี้เพิ่มห้องหรือหมวดหมู่ได้โดยไม่ต้องรอใบเบิกหรือวัสดุ
- **ชื่อคนทั้งหมด** ใช้จาก `User` แก้ชื่อที่เดียว
- **`PointTransaction.userId`** ตัดออก เพราะรายการแต้มทุกแถวอ้างใบเบิก รีวิว หรือการแลก ซึ่งบอกเจ้าของแต้มอยู่แล้ว
- **`Notification.refType`** ตัดออก เพราะโค้ดทุกจุดที่สร้างแจ้งเตือนใช้ `refType` คงที่ต่อ `type` หนึ่งค่า
- **ชื่อและหน่วยในคำขอจัดซื้อ** เหลือเฉพาะวัสดุนอกระบบ (`customName`, `customUnit`) วัสดุในระบบใช้จาก `Material` ข้อนี้ต้องยืนยัน ดูข้อ 9

ตัวอย่างใบเดิมหลัง 3NF

| ตาราง | แถวที่เก็บ |
|---|---|
| `Requisition` | 4, REQ-202611-0002, requesterId = 2, roomId = 3 |
| `RequisitionItem` | (4, 1, จ่าย 6) และ (4, 3, จ่าย 18) |
| `User` / `Room` / `Material` | ชื่อผู้เบิก ชื่อห้อง และชื่อวัสดุ อย่างละ 1 ที่ |

### สิ่งที่ดูเหมือนผิด 3NF แต่ไม่ผิด

| คอลัมน์ | ทำไมเก็บไว้ | หลักฐาน |
|---|---|---|
| `RewardRedemption.rewardName`, `pointsSpent` | เป็นค่า ณ เวลาที่แลก ของขวัญเปลี่ยนชื่อหรือแต้มภายหลังได้ `rewardId` จึงไม่ได้กำหนดค่านี้ | docs/04 หัวข้อ RewardRedemption; BR-P7 คืนแต้มเท่าที่หักจริง |
| `PointTransaction.amount` | เป็นแต้มที่ได้หรือใช้จริงในครั้งนั้น แต้มคงเหลือคือผลรวมของช่องนี้ แถวที่เป็นการแลกมีค่าเท่ากับ `pointsSpent` แต่แถวชนิดอื่นไม่มีที่ให้หา จึงเก็บเหมือนกันทุกแถว | BR-P7, BR-P8 |
| `RequisitionSignature.signerName`, `signatureImage` | เอกสารที่ออกแล้วต้องไม่เปลี่ยนตามผู้อนุมัติคนใหม่ ระบบบันทึกของผู้อนุมัติและเจ้าหน้าที่ตอนส่งออก PDF ครั้งแรก | docs/04 หัวข้อ Requisition; `requisition-documents.service.ts` (`getPdf`) |
| `Requisition.pointsEligible` | บอกว่าใบสร้างก่อนหรือหลังมีระบบแต้ม หาจากคอลัมน์อื่นไม่ได้ | BR-P4 |
| `Requisition.pickupPointsResult` | เป็นผลการตัดสินตามกติกา ณ ตอนนั้น คำนวณซ้ำได้ถ้ากติกาเหมือนเดิม แต่ถ้าเพดานแต้มเปลี่ยน ผลของใบเก่าต้องไม่เปลี่ยน | BR-P1, BR-P2; `points.rules.ts` |

### คีย์นอกที่ว่างได้แต่ห้ามซ้ำ

`PointTransaction.requisitionId`, `PointTransaction.supplyReviewId` และ `PurchaseRequest.requisitionId` ว่างได้ แต่เมื่อมีค่าจะไม่ซ้ำ จึงระบุแถวได้ทั้งแถว เอกสารนี้นับเป็นคีย์คู่แข่งในแถวที่มีค่า จึงไม่ถือเป็นการขึ้นต่อกันแบบส่งต่อ ส่วน `userId` ยังควรตัด เพราะ `redemptionId` ซ้ำได้ (หักแต้มและคืนแต้ม) จึงไม่ใช่คีย์

### ค่าที่คำนวณได้ (ตัวเอียง ขึ้นต้นด้วย / ในภาพ)

| ค่า | คำนวณจาก |
|---|---|
| `Requisition.status` | เวลาของแต่ละขั้น เช่น มี `preparedAt` แต่ยังไม่มีขั้นถัดไป = จัดเตรียมเสร็จ |
| `Requisition.receivedAt` | เวลาหลังสุดของ `officerConfirmedAt` และ `requesterConfirmedAt` (BR-R1) |
| `PurchaseRequest.status`, `RewardRedemption.status` | เวลาเริ่ม เสร็จ มอบ หรือยกเลิก |
| `Material.balance`, `available` | สูตรใน docs/04 ข้อ 3 (ระบบจริงก็ไม่เก็บ) |
| `PointTransaction.pickupDay` | วันที่ตามเวลาไทยของ `createdAt` เฉพาะแต้มมารับเอง |
| `PointTransaction.pointBalance` | ผลรวม `amount` (BR-P8, ระบบจริงก็ไม่เก็บ) |

## 7. อธิบายทุกตารางและทุกความสัมพันธ์ใน 3NF

| ตาราง | คีย์หลัก | คืออะไร | เหตุผล | อ้างอิง |
|---|---|---|---|---|
| `Requisition` ใบเบิกวัสดุ | `requisitionId` | หัวใบเบิก แยกออกมาตอน 2NF | คอลัมน์หัวเอกสารขึ้นกับ `requisitionId` อย่างเดียว | [1] น. 191–192 |
| `RequisitionItem` รายการในใบเบิก | `requisitionId`, `materialId` | แก้ M:N ระหว่างใบเบิกกับวัสดุ | จำนวนขอและจำนวนจ่ายขึ้นกับคีย์ทั้งสองตัว · วัสดุหนึ่งอยู่ในใบได้แถวเดียว จึงใช้คีย์ร่วมได้ | [1] น. 152–156, `schema.prisma` unique(requisitionId, materialId) |
| `RequisitionSignature` ลายเซ็นในใบเบิก | `requisitionId`, `signerRole` | กลุ่มข้อมูลซ้ำ "ผู้เซ็น" | 1 ใบมีได้สูงสุด 3 ผู้เซ็น จึงเป็น 1 แถวต่อผู้เซ็น · ใบที่ระบบสร้างจากคำขอจัดซื้อไม่มีลายเซ็นผู้เบิก | [1] น. 137–138, 189; `requisition-pdf.ts` พิมพ์ 3 ช่อง |
| `DeliveryPhoto` รูปหลักฐานการจัดส่ง | `requisitionId` | แยก 1:1 จากใบเบิก | มีเฉพาะใบที่ให้วางของไว้ และเป็นไฟล์ขนาดใหญ่ **ไม่ใช่เพราะกฎ NF** | [1] น. 143–145, BR-D7 |
| `CourierReview` รีวิวผู้จัดส่ง | `requisitionId` | แยก 1:1 จากใบเบิก | มีเฉพาะใบที่จัดส่งแล้วและผู้เบิกเลือกรีวิว **ไม่ใช่เพราะกฎ NF** · ไม่เก็บผู้รีวิวกับผู้จัดส่งเพราะหาได้จากใบเบิก | [1] น. 143–145, BR-C1, BR-C2 |
| `Room` ห้อง | `roomId` | ใหม่ตอน 3NF | `roomId → roomName` ซึ่ง `roomId` ไม่ใช่คีย์ของใบเบิก | [1] น. 199–203 |
| `PurchaseRequest` คำขอจัดซื้อเพิ่ม | `purchaseRequestId` | หัวคำขอ แยกออกมาตอน 2NF | คอลัมน์หัวขึ้นกับ `purchaseRequestId` อย่างเดียว | [1] น. 191–192 |
| `PurchaseRequestItem` รายการในคำขอจัดซื้อ | `purchaseRequestId`, `lineNo` | รายการในคำขอ (weak entity) | ใช้คีย์ของคำขอ + `lineNo` เพราะวัสดุนอกระบบไม่มีรหัส จึงใช้ `materialId` เป็นคีย์ไม่ได้ (คีย์หลักห้ามว่าง) | [1] น. 74, 89–90, 141–142; BR-10 |
| `Material` วัสดุ | `materialId` | ทะเบียนวัสดุ | ชื่อ รุ่น หน่วยที่อยู่ในใบเบิกและรีวิวย้ายมาที่นี่ที่เดียว | [1] น. 191–192 |
| `Category` หมวดหมู่วัสดุ | `categoryId` | ใหม่ตอน 3NF | `categoryId → categoryName` | [1] น. 199–203 |
| `MaterialImage` รูปวัสดุ | `materialId` | แยก 1:1 จากวัสดุ | รูปไม่ได้มีทุกวัสดุและเป็นไฟล์ขนาดใหญ่ **ไม่ใช่เพราะกฎ NF** | [1] น. 143–145 |
| `OpeningStock` ยอดตั้งต้น | `materialId` | แยก 1:1 จากวัสดุ | ยอดตั้งต้น เวลา และผู้บันทึกต้องมีครบหรือไม่มีเลย เมื่อแยกแล้วตั้งห้ามว่างได้ทุกช่อง **ไม่ใช่เพราะกฎ NF** | [1] น. 143–145, docs/04 หัวข้อ OpeningStock |
| `StockReceipt` การรับเข้าวัสดุ | `receiptId` | เหตุการณ์รับเข้าแต่ละครั้ง | วัสดุเดิมรับเข้าได้หลายครั้ง จึงใช้คีย์ของตัวเอง | [1] น. 146–147 |
| `SupplyReview` รีวิววัสดุ | `reviewerId`, `materialId` | แก้ M:N ระหว่างผู้ใช้กับวัสดุ | 1 คนรีวิววัสดุหนึ่งได้ครั้งเดียว · `supplyReviewId` เป็นคีย์สำรองให้รายการแต้มอ้างถึง | [1] น. 72, 152–156; BR-R3 |
| `PointTransaction` รายการเดินแต้ม | `pointTransactionId` | บัญชีแต้ม 1 แถวต่อการได้หรือใช้แต้ม | เจ้าของแต้มหาได้จากใบเบิก รีวิว หรือการแลกที่อ้างถึง จึงไม่เก็บ · (redemptionId, type) ห้ามซ้ำ กันหักหรือคืนแต้มสองครั้ง เหมือนระบบจริง | [1] น. 199; docs/04 หัวข้อ PointTransaction |
| `RewardRedemption` การแลกของขวัญ | `redemptionId` | การแลก 1 ครั้ง | ฐานข้อมูลไม่ได้ห้ามแลกของชนิดเดิมซ้ำ จึงใช้คีย์ของตัวเอง ไม่ใช้คีย์ร่วม | [1] น. 156; `schema.prisma` ไม่มี unique(userId, rewardId) |
| `Reward` ของขวัญ | `rewardId` | ทะเบียนของขวัญ | ทุกคอลัมน์ขึ้นกับ `rewardId` | BR-P5 |
| `Budget` งบประมาณ | `fiscalYear`, `fundSource` | งบ 1 แถวต่อปีและแหล่งเงิน | คีย์ร่วม 2 ตัว จำนวนเงินขึ้นกับทั้งสองตัว | [1] น. 70–71; docs/04 หัวข้อ Budget |
| `Notification` การแจ้งเตือน | `notificationId` | แจ้งเตือน 1 แถวต่อผู้รับ | ตัด `refType` เพราะ `type` บอกได้แล้ว | [1] น. 199; docs/04 หัวข้อ Notification |
| `User` ผู้ใช้ | `userId` | ผู้ใช้ทุกบทบาท | ชื่อคนที่กระจายอยู่ทุกเอกสารย้ายมาที่นี่ที่เดียว | [1] น. 191–192, 199 |
| `RequisitionApprover` ผู้อนุมัติในเอกสาร | `approverId` | ผู้อนุมัติที่ตั้งไว้ตอนนี้ | ไม่มีเส้นเชื่อม เพราะเอกสารเก็บชื่อและลายเซ็นไว้เองตอนส่งออก PDF ครั้งแรก เปลี่ยนผู้อนุมัติแล้วเอกสารเก่าต้องไม่เปลี่ยน | docs/04 หัวข้อ Requisition |

### ความสัมพันธ์ทั้ง 36 เส้น

ความสัมพันธ์ 1:N ใส่คีย์ของฝั่ง 1 ไว้ที่ฝั่ง N ([1] น. 146–147) ส่วน 1:1 ใส่คีย์ของตารางหลักไว้ที่ตารางรอง ซึ่งเป็นวิธีที่ 1 จาก 3 วิธีของตำรา ([1] น. 143–145) และผมกำหนดห้ามซ้ำเพิ่มเพื่อให้ฐานข้อมูลบังคับ 1:1 ใบเบิกและคำขอจัดซื้อต้องมีอย่างน้อย 1 รายการ (`requisition.schemas.ts`, docs/04) ความสัมพันธ์อื่นฝั่ง N มี 0 แถวได้ "ไม่บังคับ" ดูจากคอลัมน์ที่ว่างได้ใน `schema.prisma`

| ฝั่ง 1 | อีกฝั่ง | คีย์นอก | แบบ | ต้องมีฝั่ง 1 ไหม | ความหมาย |
|---|---|---|---|---|---|
| `User` | `Requisition` | `requesterId` | 1:N | บังคับ | ผู้เบิก |
| `Room` | `Requisition` | `roomId` | 1:N | ไม่บังคับ (ว่างได้) | ห้องที่ใช้ |
| `User` | `Requisition` | `acknowledgedById` | 1:N | ไม่บังคับ (ว่างได้) | ผู้รับทราบ |
| `User` | `Requisition` | `preparedById` | 1:N | ไม่บังคับ (ว่างได้) | ผู้จัดเตรียม |
| `Room` | `Requisition` | `deliveryRoomId` | 1:N | ไม่บังคับ (ว่างได้) | ห้องที่ให้ส่ง |
| `User` | `Requisition` | `courierId` | 1:N | ไม่บังคับ (ว่างได้) | ผู้จัดส่ง |
| `User` | `Requisition` | `officerConfirmedById` | 1:N | ไม่บังคับ (ว่างได้) | จนท. ที่ยืนยัน |
| `Requisition` | `RequisitionItem` | `requisitionId` | 1:N | บังคับ | รหัสใบเบิก |
| `Material` | `RequisitionItem` | `materialId` | 1:N | บังคับ | รหัสวัสดุ |
| `Requisition` | `RequisitionSignature` | `requisitionId` | 1:N | บังคับ | รหัสใบเบิก |
| `Requisition` | `DeliveryPhoto` | `requisitionId` | 1:1 | บังคับ | รหัสใบเบิก |
| `Requisition` | `CourierReview` | `requisitionId` | 1:1 | บังคับ | รหัสใบเบิก |
| `User` | `PurchaseRequest` | `requesterId` | 1:N | บังคับ | ผู้เบิก |
| `Room` | `PurchaseRequest` | `roomId` | 1:N | ไม่บังคับ (ว่างได้) | ห้องที่ใช้ |
| `User` | `PurchaseRequest` | `startedById` | 1:N | ไม่บังคับ (ว่างได้) | ผู้เริ่มดำเนินการ |
| `User` | `PurchaseRequest` | `completedById` | 1:N | ไม่บังคับ (ว่างได้) | ผู้ทำเสร็จ |
| `Requisition` | `PurchaseRequest` | `requisitionId` | 1:1 | ไม่บังคับ (ว่างได้) | รหัสใบเบิก |
| `PurchaseRequest` | `PurchaseRequestItem` | `purchaseRequestId` | 1:N | บังคับ | รหัสคำขอจัดซื้อ |
| `Material` | `PurchaseRequestItem` | `materialId` | 1:N | ไม่บังคับ (ว่างได้) | รหัสวัสดุ |
| `Category` | `Material` | `categoryId` | 1:N | บังคับ | หมวดหมู่ |
| `Material` | `MaterialImage` | `materialId` | 1:1 | บังคับ | รหัสวัสดุ |
| `Material` | `OpeningStock` | `materialId` | 1:1 | บังคับ | รหัสวัสดุ |
| `User` | `OpeningStock` | `recordedById` | 1:N | บังคับ | ผู้บันทึก |
| `Material` | `StockReceipt` | `materialId` | 1:N | บังคับ | รหัสวัสดุ |
| `User` | `StockReceipt` | `recordedById` | 1:N | บังคับ | ผู้บันทึก |
| `User` | `SupplyReview` | `reviewerId` | 1:N | บังคับ | ผู้รีวิว |
| `Material` | `SupplyReview` | `materialId` | 1:N | บังคับ | รหัสวัสดุ |
| `Requisition` | `PointTransaction` | `requisitionId` | 1:1 | ไม่บังคับ (ว่างได้) | รหัสใบเบิก |
| `SupplyReview` | `PointTransaction` | `supplyReviewId` | 1:1 | ไม่บังคับ (ว่างได้) | รหัสรีวิว |
| `RewardRedemption` | `PointTransaction` | `redemptionId` | 1:N | ไม่บังคับ (ว่างได้) | รหัสการแลก |
| `User` | `RewardRedemption` | `userId` | 1:N | บังคับ | ผู้แลก |
| `Reward` | `RewardRedemption` | `rewardId` | 1:N | บังคับ | ของขวัญ |
| `User` | `RewardRedemption` | `handedOverById` | 1:N | ไม่บังคับ (ว่างได้) | ผู้มอบ |
| `User` | `RewardRedemption` | `cancelledById` | 1:N | ไม่บังคับ (ว่างได้) | ผู้ยกเลิก |
| `User` | `Budget` | `updatedById` | 1:N | บังคับ | ผู้แก้ไข |
| `User` | `Notification` | `userId` | 1:N | บังคับ | ผู้ใช้ |

## 8. 3NF ต่างจากระบบจริงตรงไหน

| จุดที่ต่าง | ระบบจริง | 3NF | ผลของการที่ระบบเป็นแบบนี้ |
|---|---|---|---|
| รายการแรกของคำขอจัดซื้อ | อยู่ใน `PurchaseRequest` รายการที่ 2 เป็นต้นไปอยู่ใน `PurchaseRequestItem` | ทุกรายการอยู่ใน `PurchaseRequestItem` | ต้องอ่านสองที่แล้วรวมกัน (`purchase-requests.service.ts:86`) เป็นจุดที่ห่างจาก 3NF มากที่สุด |
| ชื่อและหน่วยในคำขอจัดซื้อ | คัดลอกจากวัสดุตอนสร้าง | ใช้จาก `Material` | ถ้าแก้ชื่อวัสดุ คำขอเก่ายังแสดงชื่อเดิม |
| ลายเซ็นในใบเบิก | 2 ตาราง แยกคอลัมน์ผู้อนุมัติและเจ้าหน้าที่ | `RequisitionSignature` 1 แถวต่อผู้เซ็น | ถ้าเพิ่มผู้เซ็น ต้องเพิ่มคอลัมน์ |
| ชื่อผู้เบิกใต้ลายเซ็น | ไม่เก็บ PDF ใช้ชื่อปัจจุบันจาก `User` (`requisition-pdf.ts:175`) | เก็บใน `signerName` เหมือนผู้เซ็นคนอื่น | ถ้าผู้เบิกเปลี่ยนชื่อ ชื่อใน PDF ของใบเก่าเปลี่ยนตาม แต่ลายเซ็นไม่เปลี่ยน |
| เจ้าของแต้มและวันที่มารับ | เก็บ `userId`, `pickupDay` | หาจากรายการที่อ้างถึง | ฐานข้อมูลใช้ unique(userId, pickupDay) กันได้แต้มเกินวันละครั้ง (BR-P1) ถ้าตัดออกต้องกันในโค้ดแทน |
| สถานะและ `receivedAt` | เก็บ | คำนวณ | ใช้กรองรายการและกันสองคนกดพร้อมกัน (docs/04 ข้อ 3) แต่ต้องระวังไม่ให้ขัดกับเวลาของแต่ละขั้น |
| `Notification.refType` | เก็บ | หาจาก `type` | ใช้นับแจ้งเตือนที่ยังไม่อ่านแยกตามเมนู |
| รหัส `id` ของตารางลูก | `RequisitionItem`, `OpeningStock`, `CourierReview`, `DeliveryPhoto`, `PurchaseRequestItem`, `SupplyReview` ใช้ `id` เป็นคีย์หลัก | ใช้คีย์ที่มีอยู่แล้ว (`SupplyReview` เก็บ `supplyReviewId` เป็นคีย์สำรอง) | ไม่ผิด NF เป็นการเลือกคีย์คนละวิธี ([1] น. 153, 156) |
| รูปหลักฐาน 1 รูปต่อใบ | ฐานข้อมูลยอมให้มีหลายรูป โค้ดจำกัด 1 รูป (`delivery.rules.ts:44`) | ฐานข้อมูลบังคับ 1 รูป | ภาพระบบจริงจึงเป็น 1:N |
| `officialTask` | ยังมีใน 2 ตาราง | ไม่มี | ข้อมูลเดิมที่ระบบไม่ถามแล้ว (docs/04) |

ตำราเองก็บอกว่าไม่ควรยึดการ normalize เป็นมาตรฐานสูงสุดเสมอไป และให้คำนึงถึงความต้องการของผู้ใช้ด้วย ([1] น. 178) การเก็บสถานะหรือ `userId` ในรายการแต้มจึงมีเหตุผลรองรับ ส่วนรายการแรกของคำขอจัดซื้อเป็นจุดที่ควรแก้ก่อนถ้าจะปรับ

### ถ้าแก้ระบบจริงให้เป็น 3NF ระบบเปลี่ยนไหม

- **หน้าจอและขั้นตอนของผู้ใช้ไม่จำเป็นต้องเปลี่ยน** ถ้าให้ API ส่งข้อมูลรูปเดิม ยกเว้นชื่อวัสดุในคำขอเก่าที่จะเปลี่ยนตามทะเบียนวัสดุ
- **ข้างหลังเปลี่ยน:** ตารางในฐานข้อมูล การย้ายข้อมูลเดิม โค้ดฝั่ง server ที่อ่านและเขียนตารางเหล่านั้น และเทสต์
- **งานหลัก** คือคำขอจัดซื้อและลายเซ็น ส่วนการตัด `status` และ `userId` ได้ประโยชน์น้อยแต่เสี่ยงกว่า เพราะเสียตัวกันข้อมูลชนกันในฐานข้อมูล

## 9. ข้อที่ต้องให้เจ้าของงานยืนยัน

**ชื่อวัสดุในคำขอจัดซื้อควรเป็นชื่อตอนที่ขอ หรือชื่อปัจจุบัน?** docs/04 บอกแค่ว่าคัดลอกชื่อตอนสร้าง ไม่ได้บอกว่าตั้งใจเก็บเป็นประวัติ ต่างจากของขวัญที่เขียนชัดว่า "ณ เวลาที่แลก"

- ภาพ 3NF ตอนนี้ใช้ **ชื่อปัจจุบัน** เพราะ `materialId → name, unit` เป็นการขึ้นต่อกันแบบส่งต่อตามกฎ
- ถ้าต้องการ **ชื่อตอนที่ขอ** ให้คง `materialName` และ `unit` ไว้ใน `PurchaseRequestItem` ซึ่งยังผ่าน 3NF ด้วยเหตุผลเดียวกับ `rewardName`

## 10. ตรวจอย่างไร และข้อจำกัด

สคริปต์ `src/check.py` ตรวจแล้วผ่านทุกข้อ

- คำนวณจากการขึ้นต่อกันที่ระบุไว้: 1NF มี partial 69 คอลัมน์ 2NF เหลือ 0 และ 3NF ไม่เหลือทั้ง partial และ transitive
- คอลัมน์ที่ว่างได้ของ 3NF ตรงกับ `schema.prisma` ทุกคอลัมน์ที่มีทั้งสองฝั่ง
- นำสำเนาข้อมูลจริงมาทำเป็น 1NF แตกเป็น 3NF แล้วประกอบกลับ ได้ข้อมูลเท่าเดิมทุกแถว
- `status`, `receivedAt`, `pickupDay` ที่คำนวณตรงกับค่าที่ระบบเก็บทุกแถว

ข้อจำกัด

- ข้อมูลมีน้อย (15 ใบเบิก) และบางตารางว่าง จึงเติมแถวตัวอย่างในสำเนา ได้แก่ ลายเซ็นผู้อนุมัติ การแลก งบประมาณ ผู้อนุมัติ และรูปวัสดุ
- ข้อมูลช่วยหาข้อผิดได้ แต่พิสูจน์การขึ้นต่อกันไม่ได้ การขึ้นต่อกันแต่ละข้อมาจากกติกาในเอกสารและโค้ด
- ตรวจถึง 3NF ตามขอบเขตของตำรา ([1] น. 187) ไม่ได้ตรวจ BCNF, 4NF, 5NF

## 11. แหล่งอ้างอิง

- **[1]** ฐาปนี เพ็งสุข. (2562). *การจัดการระบบฐานข้อมูลเพื่องานธุรกิจ*. มหาวิทยาลัยราชภัฏอุดรธานี. https://portal5.udru.ac.th/ebook/pdf/upload/2064627N332403C1xCxr.pdf (เลขหน้าตามที่พิมพ์ในเล่ม หน้า PDF = เลขหน้า + 27)
- **[2]** Kent, W. (1983). A Simple Guide to Five Normal Forms in Relational Database Theory. *Communications of the ACM, 26*(2). https://www.bkent.net/Doc/simple5.htm
- **เอกสารของระบบ:** `docs/01-domain.md` (BR-1 ถึง BR-16), `docs/04-data-model.md`, `docs/feat-delivery/p3/process.md` (BR-D), `docs/feat-supply-review/process.md` (BR-R, BR-C), `docs/feat-points/process.md` (BR-P)
- **โค้ด:** `server/prisma/schema.prisma`, `server/src/requisitions/requisition-pdf.ts`, `server/src/purchase-requests/purchase-requests.service.ts`, `server/src/deliveries/delivery.rules.ts` ที่ commit `338ff07`
