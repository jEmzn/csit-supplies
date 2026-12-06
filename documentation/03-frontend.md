# 03 — Front-end (`web/`)

Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4 + TanStack Query 5, พอร์ต 5173
ทุก path ด้านล่างเป็น relative จาก `web/` (โค้ดอยู่ใน `web/src/`) — ทุก screen เป็น client component (`"use client"`)
screen ID (S-01…S-10, C-01, C-02) อ้างอิงจาก [`../docs/02-user-flows-and-screens.md`](../docs/02-user-flows-and-screens.md)

## 1. Routing map

ไฟล์ใน `src/app/**/page.tsx` เป็นแค่ตัวห่อ (บางตัวครอบ `<Suspense>` เพราะใช้ `useSearchParams`) — ตัว screen จริงอยู่ใน `src/features/**`

| Route | Role | Screen ID | Component (ใน `src/features/`) | API ที่เรียก (`src/api/endpoints.ts`) |
|---|---|---|---|---|
| `/` | ทุกคน | – | `app/page.tsx` (redirect ตาม role หรือ `/login`) | – |
| `/login` | ยังไม่ login | S-01 | `auth/LoginScreen.tsx` | `login` (`POST /auth/login`) |
| `/requisitions/new` | REQUESTER | S-02 | `requisitions/NewRequisitionScreen.tsx` (+ `components/MaterialCard.tsx`, `requisitions/CartPanel.tsx`) | `rooms`, `categories`, `materials` |
| `/requisitions/new/review` | REQUESTER | S-03 | `requisitions/ReviewScreen.tsx` | `rooms`, `createRequisition` |
| `/requisitions/mine` | REQUESTER | S-04 | `requisitions/MyRequisitionsScreen.tsx` | `myRequisitions` |
| `/requisitions/[id]` | REQUESTER | S-04 | `requisitions/MyRequisitionDetailScreen.tsx` | `requisition`, `cancelRequisition` |
| `/purchase-requests/new` | REQUESTER | S-05 | `purchase/PurchaseRequestFormScreen.tsx` (+ `MaterialAutocomplete.tsx`; รับ `?materialId=`) | `materials` (autocomplete), `allMaterials`, `createPurchaseRequest` |
| `/purchase-requests/mine` | REQUESTER | S-06 | `purchase/MyPurchaseRequestsScreen.tsx` | `myPurchaseRequests` |
| `/officer/requisitions` | OFFICER | S-07 | `requisitions/OfficerRequisitionsScreen.tsx` (+ `RequisitionTable.tsx`) | `requisitions` (filter month/requester/location/number/status) |
| `/officer/requisitions/[id]` | OFFICER | S-07 | `requisitions/OfficerRequisitionDetailScreen.tsx` | `requisition`, `allMaterials` (ยอดคงเหลือปัจจุบัน), `acknowledgeRequisition`, `prepareRequisition` |
| `/officer/purchase-requests` | OFFICER | S-08 | `purchase/OfficerPurchaseRequestsScreen.tsx` (+ `PurchaseTable.tsx`) | `purchaseRequests` |
| `/officer/purchase-requests/[id]` | OFFICER | S-08 | `purchase/OfficerPurchaseRequestDetailScreen.tsx` | `purchaseRequest`, `completePurchaseRequest` |
| `/officer/reports/monthly` | OFFICER | S-09 | `reports/MonthlyReportScreen.tsx` + `MonthlyReportView.tsx` | `monthlyReport` |
| `/officer/stock` | OFFICER | S-10 | `stock/StockScreen.tsx` + `stock/ReceiveModal.tsx` (รับ `?receiveMaterialId=`) | `categories`, `materials`, `allMaterials`, `stockReceipts`, `createStockReceipt` |
| (ทุกหน้าใน `(app)`) | ทุกคน | C-01 | `components/NotificationBell.tsx` | `notifications`, `markNotificationRead` |
| (ทุกหน้าใน `(app)`) | ทุกคน | C-02 | `components/ui/StatusBadge.tsx` | – |
| อื่น ๆ | – | – | `app/not-found.tsx` | – |

โครงสร้าง layout

```text
app/layout.tsx            html lang="th", ฟอนต์ Sarabun, skip-link, <Providers>
└─ app/login/page.tsx     หน้า login (ไม่มี AuthGate)
└─ app/(app)/layout.tsx   <AuthGate> → <DraftProvider> → <AppShell>{children}</AppShell>
     └─ หน้าอื่นทั้งหมด (requisitions/*, purchase-requests/*, officer/*)
```

## 2. Providers

ซ้อนใน `src/providers/Providers.tsx` ตามลำดับ **QueryProvider → ToastProvider → AuthProvider** และ `DraftProvider` ซ้อนเพิ่มเฉพาะใน `(app)/layout.tsx`

| Provider | ไฟล์ | หน้าที่ |
|---|---|---|
| `QueryProvider` | `providers/QueryProvider.tsx` | `makeQueryClient()`: `staleTime 10s`, `refetchOnWindowFocus: false`, ไม่ retry error 4xx (retry สูงสุด 1 ครั้งกับอื่น ๆ) |
| `ToastProvider` | `providers/ToastProvider.tsx` | `useToast()` → `success/error/info`, หายเองใน 5 วินาที, `aria-live`, `data-testid="toast"` |
| `AuthProvider` | `providers/AuthProvider.tsx` | `user`, `status` (`loading`/`authed`/`anon`), `login`, `logout`; ตอนเปิดหน้าตรวจ token ด้วย `GET /auth/me`; ลงทะเบียน handler 401 กลาง (`setUnauthorizedHandler`) → ล้าง token, draft, query cache แล้ว `router.replace('/login')` |
| `DraftProvider` | `providers/DraftProvider.tsx` | draft ใบเบิก = `{ header, lines }` เก็บใน **`sessionStorage` key `csit_requisition_draft`** รอดการสลับ S-02 ↔ S-03 และ refresh; มี `setHeader`, `addMaterial`, `setQty`, `remove`, `refresh`, `clear`; ถูกล้างตอน logout/401 |

## 3. API client และการจัดการ error

`src/api/client.ts`

- `getApiBaseUrl()` อ่าน `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:3000/api/v1`, ตัด `/` ท้าย)
- `apiFetch<T>(path, { method, query, body, skipAuthRedirect, signal })`: แนบ `Authorization: Bearer <csit_token>` ถ้ามี, ส่ง JSON, `204` → `undefined`
- token: `getToken / setToken / clearToken` บน `localStorage` key **`csit_token`** (`TOKEN_KEY`)
- `buildQuery` ข้ามค่า `undefined/null/""`
- ล้มเหลว → throw `ApiError { status, code, message, details[], items[] }` (`fieldMessage(field)` ช่วยหา message ของ field)
  - network ล้มเหลว → `status 0`, `code "NETWORK_ERROR"`, ข้อความ "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่"
  - ตอบ error ตามรูป `{error:{...}}` → ใช้ `message` จาก server ตามที่ได้ (ภาษาไทยอยู่แล้ว); รูปแบบอื่น → `UNKNOWN`/`INTERNAL_ERROR`
  - **401** (ยกเว้นเมื่อ `skipAuthRedirect`, ซึ่งใช้กับ login) → `clearToken()` + เรียก unauthorized handler
- `errorMessage(e)` คืนข้อความที่ปลอดภัยต่อการแสดงผลสำหรับค่าใดก็ตามที่ถูก throw

`src/api/endpoints.ts` รวมเป็นอ็อบเจ็กต์ `api` (login, me, categories, rooms, materials, allMaterials [pageSize 100], createRequisition, myRequisitions, requisitions, requisition, cancel/acknowledge/prepareRequisition, createPurchaseRequest, myPurchaseRequests, purchaseRequests, purchaseRequest, completePurchaseRequest, createStockReceipt, stockReceipts, notifications, markNotificationRead, monthlyReport)
`src/api/types.ts` = ชื่อย่อของ type จาก `schema.d.ts` ซึ่ง generate จาก `docs/openapi.yaml` (`npm run gen:api`, ห้ามแก้มือ)

รูปแบบการใช้ error ใน UI

| กรณี | พฤติกรรม | ที่ไหน |
|---|---|---|
| 400 `VALIDATION_ERROR` | แสดง `details[]` ใต้ field/แถวที่ผิด | `ReviewScreen.tsx`, ฟอร์มอื่น ๆ |
| 409 `INSUFFICIENT_AVAILABLE` | ไฮไลต์แถวใน `err.items` พร้อม "เบิกได้ล่าสุด {available}", อัปเดต `available` ในตะกร้า (`draft.refresh`), refetch `materials`, บล็อกการส่งจนกว่าจะปรับจำนวน | `ReviewScreen.tsx` |
| 409 `INVALID_STATUS_TRANSITION` | แสดง message แล้วโหลดสถานะใหม่ (invalidate query) | `MyRequisitionDetailScreen`, `OfficerRequisitionDetailScreen`, `OfficerPurchaseRequestDetailScreen` |
| 401 | logout อัตโนมัติ | `AuthProvider` + `client.ts` |
| อื่น ๆ | toast error / `ErrorState` พร้อมปุ่มลองใหม่ | ทั่วไป |

## 4. ตรรกะตะกร้า (`src/lib/cart.ts`)

ฟังก์ชันบริสุทธิ์ (ทดสอบใน `lib/cart.test.ts`) ที่ `DraftProvider` เรียกใช้

| ฟังก์ชัน | กฎ | หมายเหตุ |
|---|---|---|
| `parseQty` | BR-2: ต้องเป็นจำนวนเต็ม ≥ 1 (รับ string/number) | ไม่ใช่ → `null` |
| `addToCart(cart, material, qty)` | BR-2, BR-4, BR-5 | `INVALID_QTY` / `OUT_OF_STOCK` (available ≤ 0) / `EXCEEDS_AVAILABLE` เมื่อ (จำนวนที่เพิ่ม + จำนวนในตะกร้าแล้ว) > `available` ข้อความ `เบิกได้สูงสุด {max} {unit}` (+ `(ในตะกร้ามีแล้ว n)`); วัสดุซ้ำ **รวมจำนวนเข้ารายการเดิม** |
| `setLineQty` | แก้จำนวนแถว ต้องจำนวนเต็ม ≥ 1 และ ≤ `available` ของแถว | |
| `removeLine`, `cartTotalQty` | – | |
| `refreshAvailability` | อัปเดต `available` ของแถวหลังได้ 409 | |
| `validateRequisitionDraft(header, cart)` | BR-3: `ROOM_ACTIVITY` ต้องเลือกห้องหรือ "สถานที่อื่น" (+ ระบุข้อความ), `OFFICIAL` ต้องมี `officialTask`; ตะกร้าต้องไม่ว่าง | คืน `HeaderErrors` |
| `buildCreateRequisitionBody` | แปลง draft เป็น body ของ `POST /requisitions` (ฟิลด์ที่ไม่เกี่ยวส่ง `null`, `purpose` ว่าง → `null`) | `room: "OTHER"` (`OTHER_LOCATION`) = สถานที่อื่น |

หมายเหตุ: ตะกร้าอยู่ฝั่ง FE ทั้งหมด ยังไม่เรียก API จนกด "ยืนยันส่งใบเบิก" ที่ S-03 (ตามแผน F1 ขั้น 7–9)

## 5. Role guard และเมนู

- `src/lib/nav.ts`: `HOME_BY_ROLE` (`REQUESTER` → `/requisitions/new`, `OFFICER` → `/officer/requisitions`), `MENU_BY_ROLE` (เมนูแยกตาม role พร้อม `testId` เช่น `nav-new-requisition`), `isPathAllowed(role, pathname)` (OFFICER เข้าได้เฉพาะ `/officer/*`; REQUESTER เข้าได้ทุกอย่างยกเว้น `/officer/*`), `isMenuActive`, `notificationHref(n)`
- `src/components/AuthGate.tsx`: `status === "anon"` → `/login`; role ไม่ตรงพื้นที่ → redirect ไปหน้าแรกของ role; ระหว่างนั้นแสดง `Spinner "กำลังตรวจสอบสิทธิ์..."` (ไม่ render เนื้อหาจนกว่าจะอนุญาต)
- สิทธิ์จริงบังคับที่ BE (403/404) — guard ฝั่ง FE เป็นเพียง UX
- `src/components/AppShell.tsx`: header (wordmark CSIT, เมนู desktop, ปุ่มเมนู mobile `menu-toggle`, กระดิ่ง, ชื่อผู้ใช้ `user-name`, ปุ่ม `logout`); เจ้าหน้าที่เห็น badge จำนวนใบ `PENDING` (query `["requisitions","pending-count"]` ใช้ `GET /requisitions?status=PENDING&pageSize=1` อ่าน `total`, poll ทุก 30 วินาที)

## 6. Notification polling (C-01)

`src/components/NotificationBell.tsx`

- `useQuery(["notifications"], api.notifications)` ด้วย `refetchInterval: 30_000` (`NOTIFICATION_POLL_MS`), `refetchIntervalInBackground: false`, `staleTime: 0`
- refetch เมื่อ **เปลี่ยนหน้า** ทุกครั้ง (effect บน `pathname`)
- เมื่อพบ notification ใหม่ (id ที่ไม่เคยเห็น) จะ `invalidateQueries` ของ `requisitions`, `purchase-requests`, `materials`, `stock-receipts` เพื่อให้ตัวเลข/รายการสดใหม่
- badge = `unreadCount`; กดรายการ → `POST /notifications/:id/read` แล้วไปหน้าตาม `notificationHref` (6 ชนิด ตามตารางใน [02-backend.md](02-backend.md) §6)
- ปิดเมื่อคลิกนอก/กด Escape; แสดงเวลาแบบ relative (`formatRelativeThai`) และชื่อชนิดจาก `labels.ts`

## 7. Labels และวันที่ พ.ศ.

**`src/lib/labels.ts`** — ตาราง enum → ข้อความไทยที่เดียว (ห้ามมี enum อังกฤษหลุดขึ้น UI; fallback `-`)

| ตาราง | ตัวอย่าง |
|---|---|
| `ROLE_LABEL` | `REQUESTER` → ผู้เบิก, `OFFICER` → เจ้าหน้าที่พัสดุ |
| `REQUISITION_TYPE_LABEL` | `ROOM_ACTIVITY` → ใช้ในห้องและกิจกรรม, `OFFICIAL` → ใช้ในราชการ |
| `REQUISITION_STATUS_LABEL` / `_SHORT_LABEL` | `PENDING` → รอรับทราบ; `ACKNOWLEDGED` → รับทราบแล้ว (กำลังจัดเตรียม); `PREPARED` → จัดเตรียมเสร็จสิ้น (มารับของได้); `CANCELLED` → ยกเลิกแล้ว |
| `PURCHASE_STATUS_LABEL` | `PENDING` → รอดำเนินการ, `DONE` → ดำเนินการเสร็จสิ้น |
| `NOTIFICATION_TYPE_LABEL` | 6 ชนิด |

ฟังก์ชัน: `roleLabel`, `requisitionTypeLabel`, `requisitionStatusLabel`, `requisitionStatusShortLabel`, `purchaseStatusLabel`, `notificationTypeLabel`

**`src/lib/date.ts`** — API ส่ง ISO (Gregorian, `+07:00`) UI แปลงเป็น พ.ศ. ตามเวลา Bangkok (UTC+7)

| ฟังก์ชัน | ผลลัพธ์ |
|---|---|
| `formatThaiDate` | `6 ธ.ค. 2569` (รับ `YYYY-MM-DD` ได้โดยไม่เลื่อนเขตเวลา) |
| `formatThaiDateTime` | `6 ธ.ค. 2569 09:30 น.` |
| `formatThaiMonthYear(year, month)` | `ธันวาคม 2569` |
| `formatRelativeThai` | เมื่อสักครู่ / n นาทีที่แล้ว / n ชั่วโมงที่แล้ว / n วันที่แล้ว / วันที่ |
| `todayBangkok`, `currentBangkokYearMonth`, `shiftMonth`, `toYearMonthKey`, `isPastDate`, `toBuddhistYear` | ตัวช่วยสำหรับฟอร์ม/รายงาน |

**`src/lib/validation.ts`** — ฟอร์มแจ้งจัดซื้อ (`validatePurchaseForm`, `buildPurchaseBody`, วันที่ต้องการไม่ย้อนหลัง), ฟอร์มรับเข้า (`validateReceiptForm`, `buildReceiptBody`: วันนี้ → ส่ง `receivedAt: null`, วันอื่นส่งเป็น `YYYY-MM-DDT12:00:00+07:00`), `validateIssuedQty` (BR-11)
อื่น ๆ: `lib/hooks.ts` (`useDebouncedValue`, ค้นหา debounce 300 ms), `lib/cn.ts` (รวม className)

## 8. Component library

อยู่ใน `src/components/` (ส่วนกลาง) และ `src/components/ui/` (primitive, export รวมที่ `ui/index.ts`)

| Component | ไฟล์ | ใช้ทำอะไร |
|---|---|---|
| `Button`, `LinkButton`, `buttonClass` | `ui/Button.tsx` | variant `primary/accent/secondary/danger/ghost`, ขนาด `md/sm`, `loading` |
| `TextField`, `SelectField`, `TextAreaField`, `FieldShell` | `ui/Field.tsx` | ฟิลด์ฟอร์มพร้อม label/hint/error |
| `Card`, `CardSection`, `PageHeader` | `ui/Card.tsx` | กรอบเนื้อหา, หัวหน้า (`data-testid="page-title"`) |
| `StatusBadge`, `Pill` | `ui/StatusBadge.tsx` | C-02 ป้ายสถานะใบเบิก/คำขอจัดซื้อ (สีตาม 01-domain), ป้าย tone ทั่วไป |
| `Modal`, `ConfirmModal` | `ui/Modal.tsx` | dialog ที่ใช้คีย์บอร์ดได้ (focus trap); `ConfirmModal` ใช้ยืนยันทุกการกระทำที่เปลี่ยนสถานะ (ไม่ใช้ `alert/confirm` ของ browser) |
| `Spinner`, `ErrorState`, `EmptyState`, `Alert` | `ui/Feedback.tsx` | โหลด/ผิดพลาด/ว่าง/แจ้งเตือน |
| `Tabs` | `ui/Tabs.tsx` | แท็บสถานะ (เช่น `tab-ALL`) |
| `Pagination` | `ui/Pagination.tsx` | แบ่งหน้า |
| `MaterialCard` | `components/MaterialCard.tsx` | การ์ดวัสดุ: รูป, ชื่อ, รุ่น, หน่วย, **ยอดคงเหลือ + ยอดที่เบิกได้**, ป้าย "หมด", ลิงก์แจ้งจัดซื้อ, ช่องจำนวน + ปุ่มเพิ่ม |
| `NotificationBell` | `components/NotificationBell.tsx` | C-01 |
| `AppShell`, `AuthGate` | `components/` | layout และ route guard |

ทุก element สำคัญมี `data-testid` (เช่น `login-email`, `material-card` + `data-code`, `cart-line`, `go-review`, `review-submit`, `notification-bell`, `confirm-modal-confirm`) เพื่อใช้ทั้งใน Vitest และ Playwright

## 9. Design system

สรุป: ธีมม่วงคราม `primary-800 #26164f` + ส้ม `accent-500 #fd9543` ได้แรงบันดาลใจจากเว็บภาควิชา (ไม่ได้คัดลอกโลโก้/เนื้อหา), ฟอนต์ Sarabun, token ทั้งหมดอยู่ใน `src/app/globals.css` (`@theme`),
ออกแบบ mobile-first ตั้งแต่ 360 px (ตารางกลายเป็นการ์ด, ตะกร้าเป็น bottom sheet, touch target ≥ 44 px), ต้องแสดง **ยอดคงเหลือคู่กับยอดที่เบิกได้** เสมอ, ข้อความไทยเป็นทางการสั้นกระชับ, ไม่ใช้ emoji, ผ่านเกณฑ์ contrast WCAG 2.1 AA (ห้ามใช้ส้มเป็นตัวอักษรบนพื้นขาว)
รายละเอียดทั้งหมด (สี, typography, spacing, layout, components, accessibility, microcopy) ดู **[`../web/DESIGN.md`](../web/DESIGN.md)**
