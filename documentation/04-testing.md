# 04 — การทดสอบ

## 1. กลยุทธ์: พีระมิดการทดสอบ

```mermaid
flowchart TB
  S["4. System e2e — Playwright (e2e/)<br/>28 tests · เบราว์เซอร์จริง + web + server + SQLite จริง"]
  F["3. FE component/unit — Vitest + Testing Library (web/)<br/>310 tests · mock API"]
  B["2. BE e2e — Jest + supertest (server/test/)<br/>265 tests · Nest app จริง + SQLite แยก (test.db)"]
  U["1. BE unit — Jest (server/src/**/*.spec.ts)<br/>199 tests · ฟังก์ชันบริสุทธิ์ + service กับ fake"]
  U --> B --> F --> S
```

| ชั้น | ตอบคำถามว่า | ความเร็ว | ฐานข้อมูล |
|---|---|---|---|
| 1. BE unit | กฎธุรกิจและการคำนวณ (balance/available, state machine, เลขใบเบิก, รายงาน, เวลา Bangkok, error mapping) ถูกไหม | วินาที | ไม่มี |
| 2. BE e2e | API ทั้งหมดทำงานตาม contract ไหม (สถานะ HTTP, รูปแบบ error, สิทธิ์, transaction, race condition, ตัวเลขตรงกับ docs/04) | หลายวินาที | `server/prisma/test.db` (แยกจาก dev.db) re-seed ทุกไฟล์ |
| 3. FE component | แต่ละ screen/component แสดงผลและตอบสนองถูกไหม (ตะกร้า, ฟอร์ม, ปุ่มตามสถานะ, การจัดการ 400/409/401) โดยไม่ต้องมี server | วินาที | ไม่มี (mock fetch/endpoints) |
| 4. System e2e | flow F1–F6 ที่ผู้ใช้ทำจริง รวม FE+BE ทำงานร่วมกันได้ไหม (CORS, token, polling, ยอดที่เปลี่ยนจริง) | ~นาที | `server/prisma/dev.db` (reset ก่อน/หลัง) |

หลักคิด: ตรรกะที่ซับซ้อนทดสอบที่ชั้นล่างสุดที่ทำได้ ชั้นบนยืนยันการประกอบกันและ flow ของผู้ใช้เท่านั้น

## 2. ผลล่าสุด

| ชุด | จำนวน | ผล |
|---|---|---|
| Server unit | 199 (20 ไฟล์) | ผ่านทั้งหมด (28 ธ.ค. 2569) |
| Server e2e | 273 (13 ไฟล์) | ผ่านทั้งหมด (28 ธ.ค. 2569) |
| Web (Vitest) | 318 (29 ไฟล์) | ผ่านทั้งหมด (28 ธ.ค. 2569) |
| System e2e (Playwright) | 28 (5 ไฟล์) | ผ่าน 27 (28 ธ.ค. 2569) ข้อที่ไม่ผ่านคือหน้า 360px ใน `05-general` ท้ายหน้าเกิน 0.25px ยังไม่มีเทสของ flow จัดส่ง ยืนยันการรับ รีวิววัสดุ และแต้ม |

> Vitest อาจล้มด้วย "Test timed out in 5000ms" เมื่อเครื่องมีงานหนักพร้อมกัน ให้รันไฟล์ที่ล้มซ้ำแยกต่างหากก่อนสรุปว่าโค้ดผิด

## 3. ชั้นที่ 1 — BE unit (`server/src/**/*.spec.ts`)

รัน: `cd server && npm test` (config: `server/jest.config.js`) · coverage: `npm run test:cov` (ใช้ `jest.cov.config.js`)

| ไฟล์ | ครอบคลุม |
|---|---|
| `src/stock/stock.calc.spec.ts` | สูตร balance/reserved/available, สถานะที่นับ/ไม่นับ (CANCELLED), หลายวัสดุ |
| `src/stock/stock.service.spec.ts` | `StockService` กับ Prisma fake, `runExclusive` ทำงานทีละงาน |
| `src/requisitions/requisition-status.spec.ts` | transition ที่อนุญาต/ไม่อนุญาต + ข้อความ 409 |
| `src/requisitions/requisition.rules.spec.ts` | `resolveLocation` (BR-3), `resolveDelivery` (BR-D), `displayLocation`, `validateAcknowledgeItems` (BR-11) |
| `src/requisitions/requisition.schemas.spec.ts` | zod schema สร้างใบเบิก (BR-2, BR-4), ยืนยันรับทราบ, query filter |
| `src/requisitions/requisition-number.spec.ts` | เลข `REQ-YYYYMM-NNNN` (BR-7), ขึ้นเดือนใหม่เริ่ม 0001, เขตเวลา Bangkok |
| `src/purchase-requests/purchase-request.schemas.spec.ts` | BR-10, `neededDate` ไม่ย้อนหลัง |
| `src/stock-receipts/received-at.spec.ts` | `resolveReceivedAt` (BR-14): null, วันนี้, อดีต, อนาคต, clock skew |
| `src/reports/monthly-report.calc.spec.ts` | สูตรรายงาน ยกมา/รับ/จ่าย/คงเหลือ ข้ามเดือน ก.ย.–ธ.ค. ตาม docs/04 §4.4 |
| `src/notifications/notification-messages.spec.ts` | รูปแบบข้อความแจ้งเตือน |
| `src/deliveries/delivery.rules.spec.ts` | การเรียงคิว กลุ่มวันครบกำหนด และหลักฐานการส่งมอบ (BR-D7) |
| `src/materials/material-sort.spec.ts` | เรียงตามชื่อ ไทย/อังกฤษ และตามความถี่ |
| `src/supply-reviews/supply-review.schemas.spec.ts` | ดาว 1–5 และความยาวข้อความ |
| `src/points/points.rules.spec.ts` | แต้มมารับเอง เพดานวัน/เดือน ข้ามเที่ยงคืนและสิ้นเดือน ใบเก่า และใบที่จ่ายจริง 0 |
| `src/common/time/bangkok.spec.ts` | แปลง/ช่วงเดือน/parse datetime เวลา Bangkok |
| `src/common/validation/zod-validation.pipe.spec.ts` | แปลง zod issue เป็น `details[]`, path รูปแบบ `items[0].x` |
| `src/common/errors/all-exceptions.filter.spec.ts` | map exception → `{error:{code,message}}`, ซ่อน 500 |

## 4. ชั้นที่ 2 — BE e2e (`server/test/*.e2e-spec.ts`)

รัน: `cd server && npm run test:e2e` (`jest --config test/jest-e2e.config.js --runInBand`)
ใช้ Nest app จริงผ่าน `configureApp` (pipeline เดียวกับ production) + SQLite `prisma/test.db` ที่ `test/global-setup.ts` ทำ migrate ให้ และแต่ละไฟล์ re-seed ด้วย `seedDatabase` (env ใน `test/test-env.ts`: `JWT_SECRET=e2e-test-secret` ฯลฯ) — ไม่แตะ `dev.db`

| ไฟล์ | จำนวน `it(` | สถานการณ์หลัก |
|---|---|---|
| `auth.e2e-spec.ts` | 16 | login ผิด/ถูก (INVALID_CREDENTIALS), field ขาด, JSON พัง; `/auth/me`; ไม่มี/ปลอม/หมดอายุ token → 401; ทุก endpoint ที่ป้องกันต้องมี token; 403 ตาม role (BR-1); 404 (route/id ผิด); CORS (origin ที่อนุญาต/preflight/origin อื่น); เสิร์ฟ `/static/materials/*.jpg` และ `imageUrl` เป็น absolute |
| `catalog-materials.e2e-spec.ts` | 12 | `/categories`, `/rooms` เรียงชื่อ; **ยอดของวัสดุทั้ง 15 ตรงกับ docs/04 §4.3**; รูปร่าง `Material`; ค้นหา `q` ชื่อ/รหัส; กรองหมวด (วัสดุหมดยังแสดง); `sort=name`; `sort=frequency` เฉพาะผู้เบิกคนนั้น; แบ่งหน้า; เจ้าหน้าที่เพิ่ม/แก้ไข/ลบวัสดุโดยประวัติไม่หาย, อัปโหลดรูป |
| `requisitions.e2e-spec.ts` | 27 | สร้างใบเบิก 3 แบบ (ห้อง/สถานที่อื่น/ราชการ) เลข `-0002`, available ลด balance เท่าเดิม; เลขเรียงต่อเนื่อง (BR-7); roomId ชนะ (BR-3); 400 หลายกรณีและไม่บันทึกอะไร; **409 `INSUFFICIENT_AVAILABLE`** แสดงทุกรายการที่ไม่พอ; **แย่ง IT-003 ชิ้นสุดท้าย — ชนะ 1 แพ้ 1**; list mine/officer, filter month/requester/location/number/status, เรียง PENDING ก่อน; detail (BR-9: ของคนอื่น 404); acknowledge (ใบ seed #6 ST-001 30→28, available เท่าเดิม), `issuedQty` ผิด → 400, ซ้ำ → 409, จ่ายน้อย → ส่วนต่างคืน available; prepare (PENDING → 409, ไม่แตะยอด, ซ้ำ → 409); **รับทราบพร้อมกัน 2 ครั้ง → 200+409**; **ยกเลิกแข่งกับรับทราบ → ชนะฝ่ายเดียว**; cancel (BR-12) คืนยอด, ใบที่รับทราบแล้ว → 409, ของคนอื่น → 404 |
| `purchase-requests-stock.e2e-spec.ts` | 23 | สร้างคำขอ (มี/ไม่มีในระบบ, หลายวัสดุ); **BR-15** จำนวนไม่มากกว่ายอดที่เบิกได้ → 400; list mine/officer และตัวกรอง; สิทธิ์ (BR-9); ต้องเริ่มดำเนินการก่อนปิด; **DONE สร้างใบเบิกอัตโนมัติ** (รวมวัสดุซ้ำ, ข้ามวัสดุนอกระบบ, คำขอเก่าไม่สร้าง); ยกเลิกได้เฉพาะ `PENDING` (**BR-16**); รับเข้า PP-001 50 รีม → 50/50; วันที่อดีต/วันนี้/อนาคต; list stock-receipts |
| `deliveries.e2e-spec.ts` | 21 | สร้างใบแบบให้จัดส่ง; แจ้งผู้จัดส่งเมื่อจัดเตรียมเสร็จ; สิทธิ์ของผู้จัดส่ง (BR-D9); คิวเรียงตามวัน; **รับงานพร้อมกัน 2 คน → 200+409** (BR-D4); คืนงาน (BR-D5); เริ่มก่อนวันไม่ได้ (BR-D6); `HAND_OVER` ไม่รับรูป / `DROP_OFF` ต้องมีรูป 1 รูป (BR-D7); ยอดไม่เปลี่ยน (BR-D8) |
| `requisition-documents.e2e-spec.ts` | 1 | ลายเซ็นเป็นส่วนตัว, ออก PDF ของใบที่จัดเตรียมเสร็จ, ลายเซ็นในเอกสารที่ออกแล้วไม่เปลี่ยน |
| `notifications.e2e-spec.ts` | 11 | แจ้งเตือนตั้งต้น (docs/04 §4.6); 7 ชนิดของใบเบิกและคำขอจัดซื้อ (ผู้รับ + รูปแบบข้อความ; ชนิดของงานจัดส่งอยู่ใน `deliveries.e2e-spec.ts`); เห็นเฉพาะของตัวเอง (BR-9); `?unread=true`, `POST read` → 204, idempotent; ของคนอื่น → 404; จำกัด 20 รายการล่าสุดแต่ `unreadCount` นับทั้งหมด |
| `reports.e2e-spec.ts` | 8 | ก.ย./ต.ค./พ.ย. 2026 ตรงกับ docs/04 §4.4 (ยกมา/รับ/จ่าย/คงเหลือ + รายการใบเบิก); วัสดุครบทุกตัวเรียงตามชื่อ; ธ.ค. ก่อน demo ไม่มีใบเบิก (PENDING ไม่นับ); หลังรับทราบ+รับเข้า แสดงในเดือนปัจจุบัน และใบยกเลิกไม่นับ |
| `supply-reviews.e2e-spec.ts` | 13 | ยืนยันการรับ 2 ฝ่าย (รวมกดพร้อมกันและกดซ้ำ), แจ้งเตือน, ตัวกรองรอยืนยัน, รีวิว 1 ครั้งต่อวัสดุ, สิทธิ์ดูรีวิว |
| `courier-reviews.e2e-spec.ts` | 7 | รีวิวผู้จัดส่ง 1 ครั้งต่อใบ, แต้มและเพดานเดือน (รวมกดพร้อมกัน), สิทธิ์, ผู้จัดส่งไม่เห็นชื่อ, แจ้งเตือน |
| `points.e2e-spec.ts` | 21 | การได้แต้มและเพดาน, ใบเก่า, จัดการของขวัญ (รวมแก้ชนกัน), แลก/มอบ/ยกเลิก (รวมกดพร้อมกัน), สิทธิ์, migration บนข้อมูลเดิม |

หมายเหตุ: คอลัมน์ "จำนวน `it`" นับเฉพาะบล็อก `it(` ที่เขียนตรง ๆ ไม่รวมแต่ละเคสที่ขยายจาก `it.each` (เช่น เคส 400 ของใบเบิก, token ที่ไม่ถูกต้อง, query ผิด) จึงน้อยกว่าตัวเลขรวมที่ jest รายงาน — ตัวเลขใน §2 คือผลจริงจาก runner

## 5. ชั้นที่ 3 — FE component (`web/src/**/*.test.ts(x)`)

รัน: `cd web && npm test` · watch: `npm run test:watch` · coverage: `npm run test:coverage` (รายงาน HTML ใน `web/coverage/`)
สภาพแวดล้อม: jsdom, `globals: true`, setup ที่ `src/test/setup.ts`, fixtures/utils ที่ `src/test/` (`vitest.config.mts`)

| ไฟล์ | จำนวน `it(` | สถานการณ์หลัก |
|---|---|---|
| `src/api/client.test.ts` | 15 | แนบ Bearer token, query builder, parse error `{error}`, network error, 204, 401 → clear token + handler, `skipAuthRedirect` |
| `src/lib/cart.test.ts` | 17 | `addToCart` (BR-2/4/5), merge ซ้ำ, เกิน available, `setLineQty`, `validateRequisitionDraft` (BR-3), `buildCreateRequisitionBody` |
| `src/lib/date.test.ts` | 13 | พ.ศ., เวลา Bangkok, relative time, `shiftMonth`, `isPastDate` |
| `src/lib/labels.test.ts` | 7 | ทุก enum มีข้อความไทย, fallback |
| `src/lib/nav.test.ts` | 5 | `isPathAllowed`, เมนูตาม role, `notificationHref` |
| `src/lib/fulfillment.test.ts` | 4 | วิธีรับวัสดุและข้อมูลการจัดส่ง (BR-D) |
| `src/lib/validation.test.ts` | 14 | ฟอร์มจัดซื้อ (BR-10, BR-15, วันที่), ฟอร์มรับเข้า (BR-14), `validateIssuedQty` |
| `src/features/requisitions/MaterialCard.test.tsx` | 7 | แสดง balance + available, ป้าย "หมด" + ปุ่มแจ้งจัดซื้อเพิ่ม, ข้อความเกินยอดที่เบิกได้ |
| `src/features/notifications/NotificationBell.test.tsx` | 10 | badge, dropdown, mark read + นำทางตามชนิด, **poll ทุก 30 วินาที**, refetch ตอนเปลี่ยน route, refresh ข้อมูลเมื่อมีแจ้งเตือนใหม่ |
| `src/components/patterns/*.test.tsx` | 2 + 6 + 8 | `StatusBadge`, pattern ต่าง ๆ, `Modal`/`ConfirmModal` (focus trap, Esc) |
| `src/features/auth/auth.test.tsx` | 17 | S-01 login/ผิด/ว่าง/ปุ่มบัญชีทดสอบ; `AuthProvider`+`AuthGate` (ไม่มี token, token หมดอายุ, ข้าม role, 401 กลาง); เมนูตาม role + badge จำนวนงานค้าง; logout |
| `src/features/requisitions/create-requisition.test.tsx` | 18 | S-02 การ์ด/ค้นหา/กรอง/ตะกร้า/dialog แจ้งจัดซื้อ; S-03 ประเภท สถานที่ และการจัดส่ง, ส่ง, **409 ไฮไลต์แถว**, ลบแถวที่ชน, 400 |
| `src/features/requisitions/lists.test.tsx` | 8 | S-04 รายการ/ว่าง/error+retry; S-07 แท็บสถานะ, filter FR-14 |
| `src/features/requisitions/requisition-detail.test.tsx` | 21 | ปุ่มตามสถานะ, timeline, ลิงก์กลับไปคำขอจัดซื้อ, ยกเลิก (รวม 409), รับทราบด้วยจำนวนที่ขอ (รวม 409, 400), จัดเตรียมเสร็จสิ้น, แก้สถานที่, ดู PDF ก่อนบันทึก, ข้อมูลและรูปหลักฐานการจัดส่ง |
| `src/features/requisitions/requisition-signatures.test.tsx` | 1 | หน้าจัดการลายเซ็น |
| `src/features/status/RequesterStatusScreen.test.tsx` | 2 | หน้า "รายการ" ของผู้เบิก |
| `src/features/deliveries/deliveries.test.tsx` | 9 | คิวงาน/งานของฉัน/ประวัติ, รับงาน (รวม 409), คืนงาน, เริ่มก่อนวันไม่ได้, ส่งมอบแบบมีและไม่มีรูป |
| `src/features/purchase/purchase.test.tsx` | 23 | S-05 (autocomplete, สองโหมด, หลายวัสดุ, BR-15, ห้ามวันที่ย้อนหลัง, 400 → field), S-06, S-08 (เริ่มดำเนินการ, ปิดไม่ได้เมื่อยอดไม่พอ, ดำเนินการเสร็จสิ้น, ยกเลิก, 409) |
| `src/features/stock/stock.test.tsx` | 7 | S-10 balance/available/reserved, ฟอร์มรับเข้า, ปฏิเสธอนาคต/ไม่ใช่จำนวนเต็ม, preselect จาก `?receiveMaterialId=`, ประวัติ |
| `src/features/reports/monthly-report.test.tsx` | 7 | S-09 ตาราง, รายการเบิก พ.ศ., empty state, เปลี่ยนเดือนไม่ต้อง refresh, ปุ่มก่อนหน้า/ถัดไป |
| `src/features/supply-reviews/supply-reviews.test.tsx` | – | ปุ่มยืนยันการรับ, ฟอร์มรีวิว, ดาวเฉลี่ยของเจ้าหน้าที่ |
| `src/features/courier-reviews/courier-reviews.test.tsx` | – | ฟอร์มรีวิวผู้จัดส่ง, ข้อความเรื่องแต้ม, มุมมองเจ้าหน้าที่และผู้จัดส่ง |
| `src/features/points/points.test.tsx` | – | หน้าแต้ม, แลก/ยกเลิก, ผลแต้มในใบเบิก, จัดการของขวัญ (รวมแก้ชนกัน) |

## 6. ชั้นที่ 4 — System e2e (Playwright, `e2e/`)

ขับเบราว์เซอร์ Chromium จริงไปยัง web (5173) และ server (3000) พร้อมกัน ไม่ mock อะไร

| ไฟล์ | tests | สถานการณ์ |
|---|---|---|
| `tests/01-auth.spec.ts` | 6 | requester1 login → S-02 + เมนูผู้เบิก; officer login → รายการใบเบิก + เมนูเจ้าหน้าที่; requester2 login; รหัสผ่านผิด → ข้อความไทย; ผู้เบิกพิมพ์ URL เจ้าหน้าที่ถูก redirect; ลบ `csit_token` แล้ว refresh → `/login`, logout |
| `tests/02-requisition-flow.spec.ts` | 9 | S-02 ST-001 = 30/28, PP-001 "หมด", ใส่เกินยอดไม่ได้; ไม่เลือกห้องส่งไม่ได้ แล้วส่งห้อง SC2-201 ได้ available ลดแต่ balance เท่าเดิม; เจ้าหน้าที่เปิดจากกระดิ่ง → รับทราบ → balance ลด → จัดเตรียมเสร็จสิ้น → ผู้เบิกเห็นแจ้งเตือน/สถานะ/จำนวนจ่าย; เจ้าหน้าที่แก้สถานที่ใช้งาน; ยกเลิกใบ "สถานที่อื่น" → available คืน; **IT-003 ชิ้นสุดท้ายถูกจองไปก่อน → หน้าตรวจทานแสดง "รายการวัสดุหมด" ปุ่มส่งถูกปิด**; **รับทราบซ้ำ 2 แท็บ → แท็บที่สองโหลดสถานะใหม่**; ผู้เบิกเปิดใบคนอื่นไม่ได้; การ์ดแสดงผลปกติ |
| `tests/03-purchase-and-stock.spec.ts` | 5 (serial) | แจ้งจัดซื้อ PP-001 จากปุ่มบนการ์ด; BR-15; วัสดุที่ไม่มีในระบบ; ยกเลิกคำขอ (BR-16); เจ้าหน้าที่เริ่มดำเนินการ → ปิดไม่ได้เพราะยอดไม่พอ → รับเข้า 25 รีม → ดำเนินการเสร็จสิ้น → ระบบสร้างใบเบิก 20 รีมให้ผู้เบิก (PP-001 เหลือ 25/5) |
| `tests/04-monthly-report.spec.ts` | 3 | พ.ย. 2569 ตรง docs/04 §4.4 (ST-001 36/0/6/30, PP-001 18/–/18/0, ใบ -0001/-0002/-0003); ก.ย. 2569 ตาราง + "ไม่พบใบเบิกวัสดุที่จ่ายแล้วในเดือนที่เลือก"; ธ.ค. 2569 มีรายการจาก flow ก่อนหน้า (PP-001 รับ 25, ST-001 จ่าย 3) และสลับเดือนโดยไม่ refresh |
| `tests/05-general.spec.ts` | 3 | หน้าเจ้าหน้าที่ทุกหน้าไม่มี enum อังกฤษหลุด และมีปี `2569`; หน้าผู้เบิกที่ 360 px ไม่มี horizontal scroll; ปุ่มส่งในหน้าตรวจทานยังมองเห็นเมื่อรายการยาว; ไม่มี CORS/`Failed to fetch` ใน console |

ไฟล์ช่วย `tests/helpers.ts`: `login`, `loginInNewContext` (context ใหม่ = localStorage แยก = ผู้ใช้อีกคน, อัดวิดีโอ), `findMaterial`, `addToCart`, `chooseRoom`, `confirmModal`, `reviewAndSubmit`, `openNotification` (reload แล้วกดกระดิ่ง), `futureDate`
**ลำดับสำคัญ**: `workers: 1`, `fullyParallel: false` — ไฟล์ 02→03→04 พึ่งสถานะที่ไฟล์ก่อนหน้าสร้างไว้ (เช่น เลข `-0002`, PP-001 รับเข้า 25, ยอดใน ธ.ค.) จึงห้ามรันแยกบางไฟล์ถ้าต้องการให้ผ่านทั้งหมด (รันทั้งชุดจะ `db:reset` ให้ก่อนเสมอ)

### 6.1 วิธีรัน

```bash
cd e2e
npm test                 # headless; ถ้ายังไม่มี server จะสตาร์ท server (npm run start:dev) และ web (npm run dev) ให้เอง
npm run test:headed      # SLOWMO=400 playwright test --headed  → เห็นเบราว์เซอร์ทำงานช้า ๆ ใช้ demo/ดีบัก
npm run report           # เปิด HTML report (playwright show-report)
npx playwright test tests/04-monthly-report.spec.ts   # รันเฉพาะไฟล์ (ระวังเรื่องลำดับด้านบน)
KEEP_DB=1 npm test       # ไม่ db:reset หลังจบ (เก็บข้อมูลหลังเทสต์ไว้ดู)
```

`global-setup.ts` รัน `npm run db:reset` ใน `server/` ก่อนเริ่ม และ `global-teardown.ts` รันอีกครั้งหลังจบ (เว้นแต่ `KEEP_DB=1`) เพื่อให้ฐานข้อมูลพร้อม demo
`playwright.config.ts`: `baseURL http://localhost:5173` (override ด้วย `WEB_URL`), locale `th-TH`, timezone `Asia/Bangkok`, viewport 1280×800, timeout 90 วินาที/test, `webServer` 2 ตัวใช้ `reuseExistingServer: true`

> ถ้าเปิด server/web ค้างไว้แล้ว Playwright จะใช้ตัวเดิม — ให้แน่ใจว่าเป็นตัวที่ชี้ `dev.db` เดียวกัน เพราะ `db:reset` จะล้างข้อมูลไฟล์นั้น

### 6.2 ดู trace / video / report

`playwright.config.ts` ตั้ง `trace: 'on'`, `video: 'on'`, `screenshot: 'only-on-failure'` ทุก test
(ไม่ว่าผ่านหรือไม่)

| อะไร | อยู่ที่ไหน | วิธีดู |
|---|---|---|
| HTML report | `e2e/playwright-report/` | `cd e2e && npm run report` (หรือ `npx playwright show-report`) — เปิดแต่ละ test ดู steps, วิดีโอ, trace, screenshot |
| Trace (`trace.zip`) | `e2e/test-results/<test-name>/trace.zip` และแนบใน HTML report | `npx playwright show-trace test-results/<test-name>/trace.zip` — timeline, DOM snapshot ก่อน/หลังทุก action, network, console |
| วิดีโอ (`.webm`) | `e2e/test-results/<test-name>/video.webm`; context เพิ่มเติม (ผู้ใช้คนที่สอง) อยู่ที่ `e2e/test-results/videos/` | เปิดด้วยเครื่องเล่นวิดีโอทั่วไปหรือจาก HTML report |
| Screenshot เมื่อ fail | `e2e/test-results/<test-name>/` | ดูใน HTML report |

โฟลเดอร์ `test-results/` และ `playwright-report/` ถูก ignore โดย git (`e2e/.gitignore`) และจะถูกสร้างใหม่ทุกครั้งที่รัน

## 7. Mapping: Integration Checklist (docs/05 §6) → test อัตโนมัติ

> **ช่องว่างที่รู้แล้ว:** งานจัดส่ง (UC-10) ครอบคลุมที่ BE e2e `deliveries` และ FE `deliveries.test.tsx` เท่านั้น ไม่มีใน Playwright

สัญลักษณ์: **อัตโนมัติ** = มี system e2e ครอบคลุมโดยตรง · **บางส่วน** = ชั้นอื่น (BE e2e / FE vitest) ครอบคลุมส่วนที่ system e2e ไม่ได้ทำ · **Manual** = ไม่มี test อัตโนมัติที่ยืนยันตรง ๆ

อ้างอิงชื่อไฟล์ใน `e2e/tests/` ด้วยเลขนำหน้า (01–05)

### ส่วนกลาง

| ข้อ | ผล | ที่ครอบคลุม |
|---|---|---|
| Login ทุกบทบาทไปหน้าแรกถูก role | บางส่วน | 01: requester1, officer, requester2 (helper `login` ตรวจ URL ปลายทางตาม role); ผู้จัดส่งไม่มีใน Playwright |
| รหัสผ่านผิด → "อีเมลหรือรหัสผ่านไม่ถูกต้อง" | อัตโนมัติ | 01: wrong password |
| ลบ token แล้ว refresh → กลับ login | อัตโนมัติ | 01: removing the token and refreshing |
| ผู้เบิกพิมพ์ `/officer/reports/monthly` → redirect | อัตโนมัติ | 01: requester typing an officer URL |
| ไม่มี error CORS ใน console | อัตโนมัติ (บางส่วน) | 05: ดัก `console.error` ที่มี CORS/Failed to fetch ในหน้าผู้เบิก; ทุก flow ที่เรียก API ข้าม origin สำเร็จก็ยืนยันทางอ้อม; BE e2e `auth.e2e-spec.ts` ทดสอบ CORS/preflight |

### F1 ส่งใบเบิก

| ข้อ | ผล | ที่ครอบคลุม |
|---|---|---|
| ค้นหา "ปากกา" / กรองหมวด / เรียง "ความถี่" | บางส่วน | 02 ใช้การค้นหาชื่อวัสดุทุก flow; **กรองหมวดและเรียงความถี่** ครอบคลุมที่ BE e2e `catalog-materials` (`categoryId`, `sort=frequency`) และ FE `create-requisition.test.tsx` ("search is debounced and sent with category and sort") — ไม่มีการคลิกกรองหมวด/เรียงใน Playwright |
| ST-001 ยอดคงเหลือ 30 / เบิกได้ 28 | อัตโนมัติ | 02: F1 S-02 shows balance + available |
| PP-001 ป้าย "หมด" ไม่มีปุ่มเพิ่ม มีปุ่มแจ้งจัดซื้อเพิ่ม | อัตโนมัติ | 02: เดียวกัน (`out-of-stock-badge`, `purchase-request-material`) |
| ST-004 ใส่ 9 → "ยอดที่เบิกได้ 8 อัน" | อัตโนมัติ | 02: เดียวกัน (ตรวจว่าข้อความมี "8") |
| ไม่เลือกห้องส่งไม่ได้ / "สถานที่อื่น" ไม่กรอกส่งไม่ได้ | บางส่วน | 02: ตรวจกรณีไม่เลือกห้อง (หน้าตรวจทาน); กรณีอื่น → FE `create-requisition.test.tsx` ("validates the type and location on review…") + BE e2e `requisitions` (400) |
| ส่งได้ทั้ง 3 แบบ และ `location` แสดงถูก | บางส่วน | 02: ห้อง SC2-201 และสถานที่อื่น; ใบราชการส่งจริงที่ BE e2e `requisitions` |
| ส่งสำเร็จได้เลข `REQ-…-0002` สถานะ "ยังไม่ได้จัดเตรียม" | อัตโนมัติ | 02: ตรวจ regex `^REQ-\d{6}-0002$` และ `status-badge` = PENDING |
| available ลดตามที่ขอ balance เท่าเดิม | อัตโนมัติ | 02: ST-001 balance 30, available 25 หลังส่ง 3 |
| เจ้าหน้าที่เห็น badge ภายใน 30 วินาที, ข้อความถูก, กดแล้วเปิดใบนั้น | บางส่วน | 02: เจ้าหน้าที่เปิดแจ้งเตือนที่มีเลขใบเบิกแล้วถูกพาไป `/officer/requisitions/:id` (ใช้ `reload` แทนการรอ 30 วินาที); **การ poll ทุก 30 วินาที** ทดสอบที่ FE `NotificationBell.test.tsx` ("polls every 30 seconds") ; รูปแบบข้อความที่ BE e2e `notifications` |
| แย่งกันเบิก 2 browser IT-003 → คนที่สองส่งไม่ได้ | อัตโนมัติ | 02: หน้าตรวจทานแสดง "รายการวัสดุหมด"; การตอบ 409 เมื่อส่งพร้อมกันจริง → BE e2e `requisitions` และ FE `create-requisition.test.tsx` |

### F4 รับทราบ / จัดเตรียม

| ข้อ | ผล | ที่ครอบคลุม |
|---|---|---|
| เจ้าหน้าที่เปิดใบ → จ่ายจริงมีค่าเริ่มต้น → รับทราบ → "กำลังจัดเตรียม" | อัตโนมัติ | 02: F4 officer acknowledges (ใช้ใบที่เพิ่งส่งเอง จำนวนเริ่มต้น 3; ใบ seed #6 ถูกทดสอบที่ BE e2e `requisitions`) |
| หลังรับทราบ ST-001 คงเหลือลด (ตัวอย่าง 30 → 28 ในใบ seed) | อัตโนมัติ | 02: ตรวจที่หน้า `/officer/stock` ว่า balance เป็น 27 (30−3); กรณี 30→28 ของใบ #6 ที่ BE e2e |
| รับทราบจ่ายน้อยกว่าที่ขอ → ส่วนต่างกลับเข้า available | เฉพาะ API | หน้าเว็บส่งจำนวนที่จ่ายเท่ากับที่ขอเสมอ; กฎของ API ยืนยันที่ BE e2e ("partial issue: the difference goes back to available") |
| ผู้เบิกได้แจ้งเตือนว่ารับทราบ + หน้ารายละเอียดมีจำนวนจ่ายจริง + ชื่อเจ้าหน้าที่ + เวลา | บางส่วน | 02: แจ้งเตือน + จำนวนจ่ายจริง; ชื่อเจ้าหน้าที่/เวลาใน timeline → FE `requisition-detail.test.tsx` |
| กด "จัดเตรียมเสร็จสิ้น" → ผู้เบิกได้แจ้งเตือน สถานะ "จัดเตรียมเสร็จสิ้น" | อัตโนมัติ | 02: ผู้เบิกเปิดแจ้งเตือนแล้วเห็นสถานะ PREPARED |
| 2 แท็บเจ้าหน้าที่รับทราบใบเดียวกัน → แท็บสอง 409 และโหลดสถานะใหม่ | อัตโนมัติ | 02: Double acknowledge in two officer tabs |

### F5 ยกเลิก

| ข้อ | ผล | ที่ครอบคลุม |
|---|---|---|
| ผู้เบิกยกเลิกใบ "ยังไม่ได้จัดเตรียม" → available คืน, เจ้าหน้าที่ได้แจ้งเตือน | อัตโนมัติ | 02: F5 cancel |
| ใบที่รับทราบแล้วไม่มีปุ่มยกเลิก | บางส่วน | 02 ยืนยันว่าปุ่มหายหลังยกเลิก; ปุ่มตามสถานะอื่น ๆ → FE `requisition-detail.test.tsx` ("button visibility per status") |
| ผู้เบิกกดยกเลิกหลังเจ้าหน้าที่รับทราบ → ข้อความ "ไม่สามารถยกเลิกได้…" | บางส่วน | ไม่มีใน Playwright; FE `requisition-detail.test.tsx` ("cancel 409 (officer acknowledged first)") + BE e2e ("cancelling an acknowledged requisition -> 409") + race "cancel racing acknowledge" |

### F2 จัดซื้อ + F6 รับเข้า

| ข้อ | ผล | ที่ครอบคลุม |
|---|---|---|
| แจ้งจัดซื้อวัสดุในระบบ (PP-001) และนอกระบบได้ | อัตโนมัติ | 03: เทส F2 |
| เลือก `neededDate` ย้อนหลังไม่ได้ | บางส่วน | FE `purchase.test.tsx` ("does not allow a past needed date"), `lib/validation.test.ts`, BE `purchase-request.schemas.spec.ts` — Playwright ใช้แต่วันอนาคต (`futureDate`) |
| เจ้าหน้าที่ได้แจ้งเตือน → รายละเอียด → ปุ่มลัด "บันทึกรับเข้า" → รับเข้า PP-001 → ยอดเพิ่ม | อัตโนมัติ | 03: เทสสุดท้าย |
| "ดำเนินการเสร็จสิ้น" → ผู้เบิกได้แจ้งเตือน คำขอเป็น "เสร็จสิ้น" และมีใบเบิกอัตโนมัติ | อัตโนมัติ | 03: เทสสุดท้าย (ตรวจ `data-status=DONE` และเลขใบเบิก) |
| ประวัติรับเข้าแสดงรายการที่เพิ่งบันทึก | บางส่วน | FE `stock.test.tsx`, BE e2e `purchase-requests-stock` |

### F3 รายงาน

| ข้อ | ผล | ที่ครอบคลุม |
|---|---|---|
| พ.ย. 2569: ST-001 36/0/6/30, PP-001 18/–/18/0, ใบ -0001/-0002/-0003 | อัตโนมัติ | 04: November 2026 |
| ก.ย. 2569: ตาราง + "ไม่พบใบเบิกวัสดุที่จ่ายแล้วในเดือนที่เลือก" | อัตโนมัติ | 04: September 2026 |
| ธ.ค. 2569: ก่อนรับทราบ "ไม่พบรายการ" → หลังรับทราบมีรายการ | บางส่วน | 04 ตรวจเฉพาะ "หลัง" (มีรายการ + รับเข้า 25 + จ่าย 3); กรณี "ก่อน" → BE e2e `reports` ("Dec 2026 before the demo…") และ FE empty state |
| เปลี่ยนเดือนไปมาโดยไม่ refresh | อัตโนมัติ | 04: December test (กด `month-prev`) + FE `monthly-report.test.tsx` |

### ทั่วไป

| ข้อ | ผล | ที่ครอบคลุม |
|---|---|---|
| ทุกหน้าใช้ได้บนมือถือ 360 px | บางส่วน | 05: ตรวจหน้าผู้เบิก — หน้าเจ้าหน้าที่และผู้จัดส่งที่ 360 px ยังต้องตรวจมือ (Chrome DevTools) |
| ไม่มี enum อังกฤษบนหน้าจอ | อัตโนมัติ (บางส่วน) | 05: สแกนหน้าเจ้าหน้าที่ 4 หน้า; หน้าผู้เบิกครอบคลุมโดย `labels.test.ts` / `StatusBadge.test.tsx` |
| วันที่แสดงเป็น พ.ศ. | อัตโนมัติ (บางส่วน) | 05: ตรวจว่ามี `2569` ในรายการใบเบิก; `lib/date.test.ts`, `monthly-report.test.tsx` |
| ไม่มี `alert` / `confirm` ของ browser | Manual | ไม่มี assertion โดยตรง — ใช้ `ConfirmModal` ทั้งระบบ (ทดสอบที่ `AppDialog.test.tsx` และ flow ใน Playwright ต้องกด modal ภายในแอป) แต่ Playwright จะ dismiss dialog ของ browser อัตโนมัติจึงไม่ล้มเมื่อมี; ควรไล่ดูตอน demo |

สรุปส่วนที่ยังต้องตรวจมือ (Manual / บางส่วน): flow จัดส่งทั้งเส้นบนเบราว์เซอร์จริง, การกรองหมวด/เรียงความถี่ผ่าน UI จริง, การรอแจ้งเตือน poll 30 วินาทีจริง ๆ, ข้อความยกเลิกหลังรับทราบบนหน้าค้าง (2 แท็บ), สถานะ ธ.ค. "ก่อน" รับทราบ (ต้องรันก่อน flow อื่น), ความพอดี 360 px ของหน้าเจ้าหน้าที่และผู้จัดส่ง, และการไม่ใช้ `alert/confirm` ของ browser

## 8. เมื่อ test ล้ม — แนวทางตรวจ

1. System e2e ล้มเป็นลูกโซ่ → ดู test แรกที่ล้ม (ไฟล์ 02–04 พึ่งสถานะต่อกัน) แล้วเปิด trace ของมัน
2. ตรวจว่าไม่มีกระบวนการอื่นใช้พอร์ต 3000/5173 กับฐานข้อมูลอื่น (`reuseExistingServer`)
3. รัน `cd server && npm run db:reset` แล้วรันใหม่ ถ้าข้อมูลถูกแก้ด้วยมือระหว่างทดสอบ
4. ถ้า BE e2e ล้มเพราะ schema — `test/global-setup.ts` จะ migrate `test.db` ให้เอง แต่ถ้า migration เปลี่ยน ให้ลบ `server/prisma/test.db` แล้วรันใหม่
