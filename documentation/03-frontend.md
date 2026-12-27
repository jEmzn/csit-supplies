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
| `/requisitions/new` | REQUESTER | S-02 | `requisitions/NewRequisitionScreen.tsx` (+ `MaterialCard.tsx`, `CartPanel.tsx`) | `categories`, `materials` |
| `/requisitions/new?purchase=<id\|new>` | REQUESTER | S-05 | `purchase/PurchaseRequestDialog.tsx` (dialog บน S-02, + `MaterialAutocomplete.tsx`) | `materials`, `rooms`, `createPurchaseRequest` |
| `/requisitions/new/review` | REQUESTER | S-03 | `requisitions/ReviewScreen.tsx` (+ `RequisitionTypeFields.tsx`, `FulfillmentFields.tsx`) | `rooms`, วัสดุล่าสุดทุก 10 วินาที, `createRequisition` |
| `/requisitions/status` (`?tab=purchases`) | REQUESTER | S-04, S-06 | `status/RequesterStatusScreen.tsx` → `requisitions/MyRequisitionsScreen.tsx`, `purchase/MyPurchaseRequestsScreen.tsx` | `myRequisitions`, `myPurchaseRequests` |
| `/requisitions/[id]` | REQUESTER | S-04 | `requisitions/MyRequisitionDetailScreen.tsx` | `requisition`, `cancelRequisition`, `confirmReceipt`, `mySupplyReviews`, `saveSupplyReview`, `deliveryPhoto` |
| `/purchase-requests/[id]` | REQUESTER | S-06 | `purchase/MyPurchaseRequestDetailScreen.tsx` | `purchaseRequest`, `cancelPurchaseRequest` |
| `/points` (`?tab=redemptions`, `?tab=history`) | REQUESTER | – | `points/PointsScreen.tsx` | `myPoints`, `rewards`, `redeemReward`, `myRedemptions`, `cancelRedemption`, `myPointTransactions` |
| `/officer/requisitions` | OFFICER | S-07 | `requisitions/OfficerRequisitionsScreen.tsx` (+ `RequisitionTable.tsx`) | `requisitions` (filter month/requester/location/number/status) |
| `/officer/requisitions/[id]` | OFFICER | S-07 | `requisitions/OfficerRequisitionDetailScreen.tsx` (+ `OfficerRequisitionLocationEditor.tsx`, `OfficerRequisitionPdfDialog.tsx`) | `requisition`, `allMaterials`, `acknowledgeRequisition`, `prepareRequisition`, `confirmReceipt`, `updateRequisitionLocation`, `previewRequisitionPdf`, `exportRequisitionPdf` |
| `/officer/requisition-signatures` | OFFICER | – | `requisitions/RequisitionSignatureSettingsScreen.tsx` | `requisitionSignatures`, `saveRequisitionSignature` |
| `/officer/purchase-requests` | OFFICER | S-08 | `purchase/OfficerPurchaseRequestsScreen.tsx` (+ `PurchaseTable.tsx`) | `purchaseRequests` |
| `/officer/purchase-requests/[id]` | OFFICER | S-08 | `purchase/OfficerPurchaseRequestDetailScreen.tsx` | `purchaseRequest`, `updatePurchaseRequestStatus`, `supplyReviewSummary`, `supplyReviews` |
| `/officer/reports/monthly` | OFFICER | S-09 | `reports/MonthlyReportScreen.tsx` + `MonthlyReportOverview.tsx`, `MonthlyReportView.tsx` | `monthlyReport` |
| `/officer/stock` | OFFICER | S-10 | `stock/StockScreen.tsx` + `ReceiveModal.tsx`, `MaterialDialogs.tsx` (รับ `?receiveMaterialId=`) | `categories`, `materials`, `stockReceipts`, `createStockReceipt`, `createMaterial`, `updateMaterial`, `removeMaterial`, `supplyReviewSummary`, `supplyReviews` |
| `/officer/rewards` | OFFICER | – | `points/OfficerRewardsScreen.tsx` (+ `RewardFormDialog.tsx`) | `redemptions`, `handOverRedemption`, `cancelRedemption`, `rewards`, `createReward`, `updateReward` |
| `/courier/deliveries` | COURIER | UC-10 | `deliveries/CourierDeliveriesScreen.tsx` (+ `DeliveryJobCard.tsx`) | `deliveries` (`queue`, `mine`) |
| `/courier/deliveries/history` | COURIER | UC-10 | `deliveries/CourierDeliveriesScreen.tsx` | `deliveries` (`history`) |
| `/courier/deliveries/[id]` | COURIER | UC-10 | `deliveries/CourierDeliveryDetailScreen.tsx` (+ `DeliverForm.tsx`) | `delivery`, `acceptDelivery`, `releaseDelivery`, `startDelivery`, `confirmDelivery` |
| (ทุกหน้าใน `(app)`) | ทุกคน | C-01 | `notifications/NotificationBell.tsx` | `notifications`, `markNotificationRead` |
| (ทุกหน้าใน `(app)`) | ทุกคน | C-02 | `components/patterns/StatusBadge.tsx` (ใน `src/`) | – |
| อื่น ๆ | – | – | `app/not-found.tsx` | – |

เส้นทางเก่าที่ยัง redirect ให้: `/requisitions/mine`, `/purchase-requests/mine` → `/requisitions/status`, และ `/purchase-requests/new[?materialId=]` → `/requisitions/new?purchase=…`

โครงสร้าง layout

```text
app/layout.tsx            html lang="th", ฟอนต์ Sarabun, skip-link, <Providers>
└─ app/login/page.tsx     หน้า login (ไม่มี AuthGate)
└─ app/(app)/layout.tsx   <AuthGate> → <DraftProvider> → <AppShell>{children}</AppShell>
     └─ หน้าอื่นทั้งหมด (requisitions/*, purchase-requests/*, officer/*, courier/*)
```

## 2. Providers

ซ้อนใน `src/providers/Providers.tsx` ตามลำดับ **QueryProvider → ToastProvider → AuthProvider** และ `DraftProvider` ซ้อนเพิ่มเฉพาะใน `(app)/layout.tsx`

| Provider | ไฟล์ | หน้าที่ |
|---|---|---|
| `QueryProvider` | `providers/QueryProvider.tsx` | `makeQueryClient()`: `staleTime 10s`, `refetchOnWindowFocus: false`, ไม่ retry error 4xx (retry สูงสุด 1 ครั้งกับอื่น ๆ) |
| `ToastProvider` | `providers/ToastProvider.tsx` | `useToast()` → `success/error/info`, หายเองใน 5 วินาที, `aria-live`, `data-testid="toast"` |
| `AuthProvider` | `providers/AuthProvider.tsx` | `user`, `status` (`loading`/`authed`/`anon`), `login`, `logout`; ตอนเปิดหน้าตรวจ token ด้วย `GET /auth/me`; ลงทะเบียน handler 401 กลาง (`setUnauthorizedHandler`) → ล้าง token, draft, query cache แล้ว `router.replace('/login')` |
| `DraftProvider` | `providers/DraftProvider.tsx` | draft ใบเบิก = หัวใบเบิก รายการวัสดุ และวิธีรับวัสดุ (`fulfillment`) เก็บใน **`sessionStorage` key `csit_requisition_draft`** รอดการสลับ S-02 ↔ S-03 และ refresh; มี `setHeader`, `addMaterial`, `setQty`, `remove`, `refresh`, `clear`; ถูกล้างตอน logout/401 |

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

`src/api/endpoints.ts` รวมทุก endpoint เป็นอ็อบเจ็กต์ `api` (auth, catalog, วัสดุ, ใบเบิก + PDF + ลายเซ็น, คำขอจัดซื้อเพิ่ม, รับเข้า, แจ้งเตือน, รายงาน และงานจัดส่ง)
`src/api/types.ts` = ชื่อย่อของ type จาก `schema.d.ts` ซึ่ง generate จาก `docs/openapi.yaml` (`npm run gen:api`, ห้ามแก้มือ)

รูปแบบการใช้ error ใน UI

| กรณี | พฤติกรรม | ที่ไหน |
|---|---|---|
| 400 `VALIDATION_ERROR` | แสดง `details[]` ใต้ field/แถวที่ผิด | `ReviewScreen.tsx`, ฟอร์มอื่น ๆ |
| 409 `INSUFFICIENT_AVAILABLE` | ไฮไลต์แถวใน `err.items` พร้อม "จำนวนไม่เพียงพอ · เบิกได้ {available} {unit}" หรือ "รายการวัสดุหมด", อัปเดต `available` ในตะกร้า (`draft.refresh`), refetch `materials`, บล็อกการส่งจนกว่าจะปรับจำนวน | `ReviewScreen.tsx` |
| 409 `INVALID_STATUS_TRANSITION` | แสดง message แล้วโหลดสถานะใหม่ (invalidate query) | `MyRequisitionDetailScreen`, `OfficerRequisitionDetailScreen`, `OfficerPurchaseRequestDetailScreen`, `CourierDeliveryDetailScreen` |
| 401 | logout อัตโนมัติ | `AuthProvider` + `client.ts` |
| อื่น ๆ | toast error / `ErrorState` พร้อมปุ่มลองใหม่ | ทั่วไป |

## 4. ตรรกะตะกร้า (`src/lib/cart.ts`)

ฟังก์ชันบริสุทธิ์ (ทดสอบใน `lib/cart.test.ts`) ที่ `DraftProvider` เรียกใช้

| ฟังก์ชัน | กฎ | หมายเหตุ |
|---|---|---|
| `parseQty` | BR-2: ต้องเป็นจำนวนเต็ม ≥ 1 (รับ string/number) | ไม่ใช่ → `null` |
| `addToCart(cart, material, qty)` | BR-2, BR-4, BR-5 | `INVALID_QTY` / `OUT_OF_STOCK` (available ≤ 0) / `EXCEEDS_AVAILABLE` เมื่อ (จำนวนที่เพิ่ม + จำนวนในตะกร้าแล้ว) > `available` ข้อความ `ยอดที่เบิกได้ {max} {unit}` (+ `(ในตะกร้ามีแล้ว n)`); วัสดุซ้ำ **รวมจำนวนเข้ารายการเดิม** |
| `setLineQty` | แก้จำนวนแถว ต้องจำนวนเต็ม ≥ 1 และ ≤ `available` ของแถว | |
| `removeLine`, `cartTotalQty` | – | |
| `refreshAvailability` | อัปเดต `available` ของแถวหลังได้ 409 | |
| `validateRequisitionHeader`, `validateRequisitionItems`, `validateRequisitionDraft` | ต้องเลือกประเภท; BR-3: `ROOM_ACTIVITY` ต้องเลือกห้องหรือ "สถานที่อื่น" (+ ระบุข้อความ), `OFFICIAL` ไม่ต้องระบุอะไรเพิ่ม; ตะกร้าต้องไม่ว่าง | เรียกที่หน้าตรวจทานตอนกดส่ง |
| `buildCreateRequisitionBody` | แปลง draft เป็น body ของ `POST /requisitions` (ฟิลด์ที่ไม่เกี่ยวส่ง `null`, `purpose` ว่าง → `null`) | `room: "OTHER"` (`OTHER_LOCATION`) = สถานที่อื่น |

หมายเหตุ: ตะกร้าอยู่ฝั่ง FE ทั้งหมด ยังไม่จองยอดจนกด "ยืนยันส่งใบเบิกวัสดุ" ที่ S-03

**วิธีรับวัสดุ (`src/lib/fulfillment.ts`)**: `withDeliveryDefaults` (สถานที่จัดส่งเริ่มจากสถานที่ใช้งาน), `validateFulfillment` (BR-D2, D3), `buildFulfillment` (แปลงเป็นส่วนหนึ่งของ body)

## 5. Role guard และเมนู

- `src/lib/nav.ts`: `HOME_BY_ROLE` (`REQUESTER` → `/requisitions/new`, `OFFICER` → `/officer/requisitions`, `COURIER` → `/courier/deliveries`), `MENU_BY_ROLE` (เมนูแยกตาม role พร้อม `testId` เช่น `nav-new-requisition`), `isPathAllowed(role, pathname)` (OFFICER เข้าได้เฉพาะ `/officer/*`; COURIER เข้าได้เฉพาะ `/courier/*`; REQUESTER เข้าได้ทุกอย่างที่เหลือ), `isMenuActive`, `notificationHref(n)`
- `src/features/auth/AuthGate.tsx`: `status === "anon"` → `/login`; role ไม่ตรงพื้นที่ → redirect ไปหน้าแรกของ role; ระหว่างนั้นแสดง `Spinner "กำลังตรวจสอบสิทธิ์..."` (ไม่ render เนื้อหาจนกว่าจะอนุญาต)
- สิทธิ์จริงบังคับที่ BE (403/404) — guard ฝั่ง FE เป็นเพียง UX
- เมนู: ผู้เบิก "เบิกวัสดุ" · "ประวัติ" · "แต้มสะสม" · "โปรไฟล์" / เจ้าหน้าที่ "รายงานวัสดุรายเดือน" · "ใบเบิกวัสดุ" · "คำขอจัดซื้อเพิ่ม" · "คลังวัสดุ" · "ของขวัญ" · "จัดการลายเซ็น" / ผู้จัดส่ง "งานจัดส่ง" · "ประวัติงานจัดส่ง"
- `src/components/layout/`: `AppShell` ประกอบ `AppHeader` (wordmark, กระดิ่ง, `AccountMenu`), `OfficerSidebar` (เจ้าหน้าที่) และ `RequesterNavigation` (ผู้เบิกและผู้จัดส่ง); เจ้าหน้าที่เห็น badge จำนวนใบเบิกและคำขอจัดซื้อที่ `PENDING` (`status-counts.ts` ของแต่ละ feature, โหลดใหม่ทุก 30 วินาที)

## 6. Notification polling (C-01)

`src/features/notifications/NotificationBell.tsx`

- `useQuery(["notifications"], api.notifications)` ด้วย `refetchInterval: 30_000` (`NOTIFICATION_POLL_MS`), `refetchIntervalInBackground: false`, `staleTime: 0`
- refetch เมื่อ **เปลี่ยนหน้า** ทุกครั้ง (effect บน `pathname`)
- เมื่อพบ notification ใหม่ (id ที่ไม่เคยเห็น) จะ `invalidateQueries` ของ `requisitions`, `purchase-requests`, `materials`, `stock-receipts` เพื่อให้ตัวเลข/รายการสดใหม่; เจ้าหน้าที่ได้ toast เมื่อมีใบเบิกหรือคำขอจัดซื้อใหม่
- badge = `unreadCount`; กดรายการ → `POST /notifications/:id/read` แล้วไปหน้าตาม `notificationHref` (10 ชนิด ตามตารางใน [02-backend.md](02-backend.md) §6)
- ปิดเมื่อคลิกนอก/กด Escape; แสดงเวลาแบบ relative (`formatRelativeThai`) และชื่อชนิดจาก `labels.ts`

## 7. Labels และวันที่ พ.ศ.

**`src/constants/status-labels.ts`** — ตาราง enum → ข้อความไทยที่เดียว (ฟังก์ชันช่วยอยู่ใน `src/lib/labels.ts`) (ห้ามมี enum อังกฤษหลุดขึ้น UI; fallback `-`)

| ตาราง | ตัวอย่าง |
|---|---|
| `ROLE_LABEL` | `REQUESTER` → ผู้เบิก, `OFFICER` → เจ้าหน้าที่พัสดุ, `COURIER` → ผู้จัดส่งวัสดุ |
| `REQUISITION_TYPE_LABEL` | `ROOM_ACTIVITY` → เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม, `OFFICIAL` → เพื่อใช้ในงานราชการ |
| `REQUISITION_STATUS_LABEL` | `PENDING` → ยังไม่ได้จัดเตรียม; `ACKNOWLEDGED` → กำลังจัดเตรียม; `PREPARED` → จัดเตรียมเสร็จสิ้น (ใบที่ให้จัดส่งต่อท้ายว่า "(รอจัดส่ง)"); `ASSIGNED` → ผู้จัดส่งรับงานแล้ว; `OUT_FOR_DELIVERY` → กำลังจัดส่ง; `DELIVERED` → จัดส่งแล้ว; `RECEIVED` → รับวัสดุแล้ว; `CANCELLED` → ยกเลิก |
| `PURCHASE_STATUS_LABEL` | `PENDING` → รอดำเนินการ, `IN_PROGRESS` → กำลังดำเนินการ, `DONE` → เสร็จสิ้น, `CANCELLED` → ยกเลิก |
| `FULFILLMENT_METHOD_LABEL`, `DELIVERY_SLOT_LABEL`, `HANDOVER_METHOD_LABEL` | มารับเอง / ให้จัดส่ง; ช่วงเช้า / ช่วงบ่าย / ไม่ระบุช่วงเวลา; ส่งถึงมือ / วางไว้ ณ จุดที่ระบุ |
| `NOTIFICATION_TYPE_LABEL` | 10 ชนิด |

ฟังก์ชัน: `roleLabel`, `requisitionTypeLabel`, `requisitionStatusLabel`, `requisitionStatusText` (รวมคำว่า "รอจัดส่ง"), `purchaseStatusLabel`, `notificationTypeLabel`

ข้อความอื่นบนหน้าจอแยกไฟล์ตามเรื่องใน `src/constants/` (`requisitions.ts`, `purchase.ts`, `stock.ts`, `reports.ts`, `deliveries.ts` ฯลฯ)

**`src/lib/date.ts`** — API ส่ง ISO (Gregorian, `+07:00`) UI แปลงเป็น พ.ศ. ตามเวลา Bangkok (UTC+7)

| ฟังก์ชัน | ผลลัพธ์ |
|---|---|
| `formatThaiDate` | `6 ธ.ค. 2569` (รับ `YYYY-MM-DD` ได้โดยไม่เลื่อนเขตเวลา) |
| `formatThaiDateTime` | `6 ธ.ค. 2569 09:30 น.` |
| `formatThaiMonthYear(year, month)` | `ธันวาคม 2569` |
| `formatRelativeThai` | เมื่อสักครู่ / n นาทีที่แล้ว / n ชั่วโมงที่แล้ว / n วันที่แล้ว / วันที่ |
| `todayBangkok`, `currentBangkokYearMonth`, `shiftMonth`, `toYearMonthKey`, `isPastDate`, `toBuddhistYear` | ตัวช่วยสำหรับฟอร์ม/รายงาน |

**`src/lib/validation.ts`** — ฟอร์มแจ้งจัดซื้อ (`validatePurchaseForm`, `buildPurchaseBody`, วันที่ต้องการไม่ย้อนหลัง, `purchaseStockErrors` สำหรับ BR-15), ฟอร์มรับเข้า (`validateReceiptForm`, `buildReceiptBody`: วันนี้ → ส่ง `receivedAt: null`, วันอื่นส่งเป็น `YYYY-MM-DDT12:00:00+07:00`), `validateIssuedQty` (BR-11 ยังไม่ถูกใช้ในหน้าจอ)
อื่น ๆ: `lib/hooks.ts` (`useDebouncedValue`, ค้นหา debounce 300 ms), `lib/cn.ts` (รวม className)

## 8. Component library

แบ่งเป็น 3 ชั้น: `src/components/ui/shadcn/` (primitive ของ shadcn/ui), `src/components/patterns/` (ประกอบจาก primitive ใช้ร่วมกันทุก feature) และ `src/components/layout/` (โครงหน้า) ส่วน component เฉพาะเรื่องอยู่ใน `src/features/<เรื่อง>/`

| Component | ไฟล์ (ใน `components/patterns/`) | ใช้ทำอะไร |
|---|---|---|
| `Modal`, `ConfirmModal` | `AppDialog.tsx` | dialog ที่ใช้คีย์บอร์ดได้; `ConfirmModal` ใช้ยืนยันการกระทำที่ย้อนไม่ได้ (ไม่ใช้ `alert/confirm` ของ browser) |
| `TextField`, `SelectField`, `TextAreaField`, `FieldShell` | `FormFields.tsx` | ฟิลด์ฟอร์มพร้อม label/hint/error |
| `DatePickerField` | `DatePickerField.tsx` | ปฏิทิน พ.ศ. |
| `StatusBadge`, `Pill` | `StatusBadge.tsx` | C-02 ป้ายสถานะ และป้าย tone ทั่วไป |
| `HorizontalStatusTimeline` | `HorizontalStatusTimeline.tsx` | timeline สถานะใบเบิกและคำขอจัดซื้อ |
| `LoadingState`, `ErrorState`, `EmptyState` | `AsyncState.tsx` | โหลด/ผิดพลาด/ว่าง |
| `Tabs`, `StatusTabsList` | `FilterTabs.tsx`, `StatusTabsList.tsx` | แท็บ และแท็บสถานะพร้อมจำนวน |
| `Pagination`, `TableViewport` | `ListPagination.tsx`, `TableViewport.tsx` | แบ่งหน้า และกรอบตาราง |
| `CardSection`, `PageHeader`, `PageBackLink`, `DetailList` | `PageSections.tsx` | ส่วนประกอบของหน้า |
| `RequestDetailLayout`, `MaterialThumbnail` | ไฟล์ชื่อเดียวกัน | โครงหน้ารายละเอียด และรูปวัสดุขนาดเล็ก |

ทุก element สำคัญมี `data-testid` (เช่น `login-email`, `material-card` + `data-code`, `cart-line`, `go-review`, `review-submit`, `notification-bell`, `confirm-modal-confirm`) เพื่อใช้ทั้งใน Vitest และ Playwright

## 9. Design system

สรุป: ธีมม่วงคราม `primary-800 #26164f` + ส้ม `accent-500 #fd9543` ได้แรงบันดาลใจจากเว็บภาควิชา (ไม่ได้คัดลอกโลโก้/เนื้อหา), ฟอนต์ Sarabun, token ทั้งหมดอยู่ใน `src/styles/tokens.css`,
ออกแบบ mobile-first ตั้งแต่ 360 px (ตารางกลายเป็นการ์ด, ตะกร้าเป็น bottom sheet, touch target ≥ 44 px), ต้องแสดง **ยอดคงเหลือคู่กับยอดที่เบิกได้** เสมอ, ข้อความไทยเป็นทางการสั้นกระชับ, ไม่ใช้ emoji, ผ่านเกณฑ์ contrast WCAG 2.1 AA (ห้ามใช้ส้มเป็นตัวอักษรบนพื้นขาว)
รายละเอียดทั้งหมด (สี, typography, spacing, layout, components, accessibility, microcopy) ดู **[`../web/DESIGN.md`](../web/DESIGN.md)**
