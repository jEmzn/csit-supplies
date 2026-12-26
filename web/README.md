# CSIT Supplies Management System — Front-end (Demo)

ระบบจัดการวัสดุ ภาควิชาวิทยาการคอมพิวเตอร์และเทคโนโลยีสารสนเทศ ม.นเรศวร

Next.js (App Router) + TypeScript + Tailwind CSS v4 + TanStack Query. Implements FE-01 … FE-14 from
`../docs/05-work-split-and-integration.md` against the contract in `../docs/openapi.yaml`.
Design rationale and tokens: [DESIGN.md](DESIGN.md).

## Setup

```bash
cd web
npm install
cp .env.example .env.local      # required once: .env.local is not in git
npm run dev                     # http://localhost:5173
```

Requirements: Node 20+ (developed on Node 22). The first build downloads the Sarabun font from Google Fonts (`next/font/google`), so it needs internet access once.

### Environment

| Variable | Default | Meaning |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:3000/api/v1` | API base URL, no trailing slash. Prism mock: `http://localhost:4010` |

The dev/prod servers always use **port 5173** (`next dev -p 5173`, `next start -p 5173`) because the back-end uses 3000 and its CORS allows `http://localhost:5173`.

### Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Next dev server on 5173 |
| `npm run build` / `npm start` | Production build / serve on 5173 |
| `npm run lint` | ESLint (next/core-web-vitals + typescript + react-hooks rules) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest + React Testing Library (jsdom), single run |
| `npm run test:watch` | Vitest watch mode |
| `npm run test:coverage` | Tests with v8 coverage (`coverage/`) |
| `npm run gen:api` | Regenerate `src/api/schema.d.ts` from `../docs/openapi.yaml` (`openapi-typescript`) |
| `npm run mock` | Prism mock server on 4010 (`npx @stoplight/prism-cli mock ../docs/openapi.yaml -p 4010`) |

Working against the mock:

```bash
npm run mock                                              # terminal 1
NEXT_PUBLIC_API_BASE_URL=http://localhost:4010 npm run dev # terminal 2
```

Prism does not keep state (submitting does not change lists) and always returns the yaml examples, which is expected (see 05 §3).

## Folder structure

```
web/
├─ DESIGN.md, README.md, .env.example
├─ vitest.config.mts, eslint.config.mjs, next.config.ts
└─ src/
   ├─ api/
   │  ├─ schema.d.ts         generated from openapi.yaml (do not edit)
   │  ├─ types.ts            friendly aliases of the schema types
   │  ├─ client.ts           central fetch wrapper: base URL, Bearer token, 401 handling, {error:{code,message}} parsing, ApiError
   │  └─ endpoints.ts        one typed function per API endpoint (`api.materials(...)`, ...)
   ├─ constants/             UI text and status labels
   ├─ lib/                   pure, unit-tested logic
   │  ├─ labels.ts           lookups for Thai labels
   │  ├─ date.ts             Buddhist-era formatting, Bangkok time, relative time, month helpers
   │  ├─ cart.ts             cart rules (BR-2..BR-5), requisition header rules (BR-3), request body builder
   │  ├─ fulfillment.ts      pickup or delivery details (BR-D)
   │  ├─ validation.ts       purchase request (BR-10, no past date), stock receipt (BR-14), issued qty (BR-11)
   │  ├─ nav.ts              role menus, route guard rule, notification -> route map
   │  └─ hooks.ts, cn.ts
   ├─ providers/             QueryProvider, AuthProvider, ToastProvider, DraftProvider (cart), Providers
   ├─ components/            shared components
   │  ├─ layout/             AppShell, header, footer, account menu, officer sidebar
   │  ├─ patterns/           forms, dialogs, status badges, pagination, and other shared patterns
   │  └─ ui/shadcn/           UI primitives
   ├─ features/              screens, feature components, and their tests
   │  ├─ auth/               login and AuthGate
   │  ├─ notifications/      NotificationBell (C-01)
   │  ├─ requisitions/       requisition screens, MaterialCard, and cart
   │  ├─ deliveries/         courier screens (UC-10)
   │  └─ purchase/, stock/, reports/, status/
   ├─ app/                   Next routes — thin pages that render a feature screen
   │  ├─ layout.tsx, page.tsx, not-found.tsx, login/
   │  └─ (app)/…             authenticated routes (AuthGate + AppShell + DraftProvider in (app)/layout.tsx)
   └─ test/                  setup, `next/navigation` mock, fixtures, `renderWithProviders`, `mockFetch`
```

## Routing map (route → screen → APIs)

| Route | Role | Screen | APIs |
|---|---|---|---|
| `/` | any | redirect to role home or `/login` | – |
| `/login` | public | S-01 `LoginScreen` | `POST /auth/login`; `GET /auth/me` (on load) |
| `/requisitions/new` | REQUESTER | S-02 `NewRequisitionScreen` | `GET /categories`, `/materials?q&categoryId&sort&page&pageSize` |
| `/requisitions/new/review` | REQUESTER | S-03 `ReviewScreen` | `GET /rooms`, `POST /requisitions` |
| `/requisitions/status[?tab=purchases]` | REQUESTER | `RequesterStatusScreen`, S-04 and S-06 | `GET /requisitions/mine`, `GET /purchase-requests/mine` |
| `/requisitions/{id}` | REQUESTER | S-04 `MyRequisitionDetailScreen` | `GET /requisitions/{id}`, `POST /requisitions/{id}/cancel` |
| `/requisitions/new` (dialog) | REQUESTER | S-05 `PurchaseRequestDialog` | `GET /materials`, `POST /purchase-requests` |
| `/purchase-requests/{id}` | REQUESTER | S-06 `MyPurchaseRequestDetailScreen` | `GET /purchase-requests/{id}`, `POST …/cancel` |
| `/officer/requisitions` | OFFICER | S-07 `OfficerRequisitionsScreen` | `GET /requisitions?month&requester&location&number&status` |
| `/officer/requisitions/{id}` | OFFICER | S-07 `OfficerRequisitionDetailScreen` | `GET /requisitions/{id}`, `GET /materials`, `POST …/acknowledge`, `POST …/prepare`, `PATCH …/location`, `GET`/`POST …/pdf` |
| `/officer/requisition-signatures` | OFFICER | `RequisitionSignatureSettingsScreen` | `GET /requisition-signatures`, `PUT …/approver`, `PUT …/officer` |
| `/officer/purchase-requests` | OFFICER | S-08 `OfficerPurchaseRequestsScreen` | `GET /purchase-requests?month&requester&location&material&status` |
| `/officer/purchase-requests/{id}` | OFFICER | S-08 `OfficerPurchaseRequestDetailScreen` | `GET /purchase-requests/{id}`, `PATCH /purchase-requests/{id}/status` |
| `/officer/stock[?receiveMaterialId=]` | OFFICER | S-10 `StockScreen` | `GET /materials`, `/categories`, `POST /stock-receipts`, `GET /stock-receipts?materialId`, `POST`/`PATCH`/`DELETE /materials` |
| `/officer/reports/monthly` | OFFICER | S-09 `MonthlyReportScreen` | `GET /reports/monthly?year&month` |
| `/courier/deliveries` | COURIER | UC-10 `CourierDeliveriesScreen` | `GET /deliveries?scope=queue`, `scope=mine` |
| `/courier/deliveries/history` | COURIER | UC-10 `CourierDeliveriesScreen` | `GET /deliveries?scope=history` |
| `/courier/deliveries/{id}` | COURIER | UC-10 `CourierDeliveryDetailScreen` | `GET /deliveries/{id}`, `POST …/accept`, `release`, `start`, `deliver` |
| (top bar) | any | C-01 `NotificationBell` | `GET /notifications` (30 s + route change), `POST /notifications/{id}/read` |
| (sidebar) | OFFICER | pending-count badges on the menu | `GET /requisitions` and `GET /purchase-requests` with `status=PENDING&pageSize=1` (30 s) |

## State and data fetching

* **Server state**: TanStack Query. Query keys are rooted by resource (`["requisitions", …]`, `["materials", …]`, `["purchase-requests", …]`, `["stock-receipts", …]`, `["reports", …]`, `["notifications"]`) so a mutation can invalidate a whole family.
* **Polling**: `NotificationBell` uses `refetchInterval: 30_000` and also refetches on every pathname change. When a *new* notification id appears, it invalidates `requisitions`, `purchase-requests`, `materials` and `stock-receipts` so the open page stays consistent.
* **After mutations**: submit/cancel/acknowledge/prepare/done/receive invalidate the affected families and update the detail cache from the response. 409 responses show the server's Thai message and reload the resource.
* **Requisition draft** (type, room/other location, pickup or delivery details, cart): React context `DraftProvider` mounted in `(app)/layout.tsx`; mirrored to `sessionStorage` (`csit_requisition_draft`) so it survives S-02 ↔ S-03 navigation and a refresh; cleared on successful submit and on logout.
* **Everything is client-rendered** (auth token lives in `localStorage`); pages in `src/app` are thin wrappers around `"use client"` feature screens. Pages using `useSearchParams` are wrapped in `<Suspense>`.

## Auth flow

1. `POST /auth/login` → `localStorage["csit_token"] = token`, user kept in `AuthProvider`, redirect to the role home (REQUESTER → `/requisitions/new`, OFFICER → `/officer/requisitions`, COURIER → `/courier/deliveries`).
2. On every page load `AuthProvider` calls `GET /auth/me` when a token exists. Failure → token removed, status `anon`.
3. `api/client.ts` attaches `Authorization: Bearer <token>`. Any **401** (except the login call itself, which returns `INVALID_CREDENTIALS`) clears the token and calls the handler registered by `AuthProvider`, which resets the query cache and redirects to `/login`.
4. `AuthGate` (in `(app)/layout.tsx`) is the route guard: anonymous → `/login`; anyone opening a URL of another role (`/officer/**`, `/courier/**` or the requester pages) is redirected to their own home page.
5. Logout: remove token, clear the query cache and the draft, go to `/login` (there is no logout endpoint in the demo).

Errors: `ApiError { status, code, message, details[], items[] }`. `details` map to form fields (400), `items` carries the latest `available` for `INSUFFICIENT_AVAILABLE` (409). Network failures become `ApiError(status 0, NETWORK_ERROR)` with a Thai message.

## Testing

```bash
npm test                # 242 tests in 22 files
npm run test:coverage
```

* Vitest + React Testing Library in jsdom. `next/navigation` is mocked globally (`src/test/navigation-mock.ts`, controlled through `navState` / `router`). `fetch` is stubbed per test with `mockFetch({ "GET /materials": {...} })` (`src/test/utils.tsx`), no network.
* Unit: enum labels, Buddhist-era dates, API client (token header, 401 handling, error parsing, query string), cart rules BR-2..BR-5, requisition header BR-3, purchase request validation (BR-10, no past `neededDate`), stock receipt BR-14, delivery details, nav/route guard rules.
* Component/screen: `StatusBadge`, `ConfirmModal`, `NotificationBell` (badge, list, mark read + navigation per type, 30 s polling, refetch on route change), `MaterialCard` (out of stock offers a purchase request instead of add), login + route guard + menus per role, S-02 (search/filter/sort, cart merge, max available, BR-3), S-03 (409 highlight, 400), requisition detail button visibility per status for requester and officer (acknowledge/prepare/cancel flows incl. 409), purchase request form (prefill, autocomplete, several materials, BR-15, confirm modal, no past date), officer lists/filters, stock receive modal, monthly report (including the empty state "ไม่พบใบเบิกวัสดุที่จ่ายแล้วในเดือนที่เลือก"), courier queue and handover.

## Selectors for system tests (Playwright)

All interactive/key elements have a stable `data-testid` (and visible Thai labels / ARIA roles). Prefer these:

| Area | Selectors |
|---|---|
| Login (S-01) | `login-email`, `login-password`, `login-submit`, `login-error`, `demo-account-{requester1,requester2,officer,courier1,courier2,head}` (fill the form) |
| Shell | `main-nav`, `officer-sidebar`, `nav-new-requisition`, `nav-item-status`, `nav-officer-report`, `nav-officer-requisitions`, `nav-officer-purchases`, `nav-officer-stock`, `nav-officer-signatures`, `nav-courier-deliveries`, `nav-courier-history` (phone menu of the requester: same id + `-mobile`), `user-menu-toggle`, `user-name`, `logout`, `menu-toggle`, `mobile-nav`, `mobile-logout` |
| Bell (C-01) | `notification-bell`, `notification-badge`, `notification-panel`, `notification-item` (`data-read`), `notification-empty` |
| Confirm modal | `confirm-modal`, `confirm-modal-confirm`, `confirm-modal-cancel` |
| S-02 | `material-search`, `material-filters`, `material-list`, `material-card` (`data-code="ST-001"`), `material-name`, `material-balance`, `material-available`, `out-of-stock-badge`, `purchase-request-material`, `open-purchase-request`, `add-to-cart`, `decrease-cart-qty`, `qty-input`, `qty-error`; cart: `cart`, `cart-toggle`, `cart-items`, `cart-line`, `cart-qty-{materialId}`, `cart-remove-{materialId}`, `cart-total`, `cart-empty`, `go-review` |
| S-03 | `review-type-card-{ROOM_ACTIVITY,OFFICIAL}`, `room-select`, `other-location`, `fulfillment-{PICKUP,DELIVERY}`, `delivery-room-select`, `delivery-other-location`, `delivery-date`, `delivery-slot-{slot}`, `delivery-handover-{HAND_OVER,DROP_OFF}`, `delivery-note`, `review-row` (`data-conflict`), `conflict-note`, `review-qty-{materialId}`, `review-errors`, `review-edit`, `review-submit` |
| S-04 | list: `requisition-table`, `requisition-row` (`data-number`, `data-status`), `requisition-link`; detail: `req-number`, `req-location`, `status-badge` (`data-status`), `timeline`, `timeline-{key}`, `items-table`, `item-row`, `requested-qty`, `issued-qty`, `delivery-details`, `delivery-photos`, `cancel-requisition`, `cancel-notice` |
| S-05 | `purchase-request-dialog`, `mode-{option}`, `material-autocomplete`, `autocomplete-option`, `clear-material`, `pr-material-name`, `pr-spec`, `pr-unit`, `pr-needed-date`, `pr-reason`, `pr-submit`, `pr-summary` |
| S-06 / S-08 | `purchase-table`, `purchase-row` (`data-status`), `tab-{status}`, `tab-count-{status}`; detail: `pr-requester`, `pr-material`, `pr-usage`, `pr-requisition-link`, `cancel-purchase-request`, `mark-in-progress`, `completion-shortages`, `go-receive`, `mark-done` |
| S-07 | list: `tab-{status}`, `filter-month`, `filter-requester`, `filter-location`, `filter-number`; detail: `current-balance`, `acknowledge`, `ack-summary`, `prepare`, `status-notice`, `export-requisition-pdf`, `requisition-pdf-dialog` |
| S-09 | `month-picker`, `period-select`, `month-prev`, `month-next`, `month-select`, `year-select`, `report-summary`, `summary-row` (`data-code`), `carried-over`, `received`, `issued`, `closing`, `report-requisition-row` (`data-number`), `report-empty` |
| S-10 | `tab-balance`, `tab-history`, `stock-search`, `stock-category`, `stock-table`, `stock-row` (`data-code`), `stock-balance`, `stock-available`, `stock-reserved`, `receive-open`, `receive-modal`, `receive-material`, `receive-quantity`, `receive-date`, `receive-submit`, `receive-cancel`, `history-table`, `history-row` |
| Courier (UC-10) | `tab-queue`, `tab-mine`, `due-{OVERDUE,TODAY,UPCOMING}`, `delivery-job`, `deliveries-empty`, `delivery-history`, `accept-delivery`, `release-delivery`, `start-delivery`, `not-yet-due`, `deliver-form`, `deliver-method`, `photo-input`, `add-photo`, `photo-preview`, `result-note`, `confirm-delivery` |
| Generic | `loading`, `error-state`, `error-{fieldId}`, `page-title`, `page-prev`, `page-next`, `page-info` |

## Notes for integration

* Date fields open a พ.ศ. calendar picker; the value sent to the API is always `YYYY-MM-DD`. Dates are displayed in พ.ศ. everywhere.
* `GET /materials` is called with `pageSize=100` for "all materials" (officer detail balance column, stock receive dropdown, purchase-request prefill). Max page size in the contract is 100, which covers the demo catalogue.
* Receipt dates: when the chosen date is today, `receivedAt: null` is sent (server uses "now"); for past dates `YYYY-MM-DDT12:00:00+07:00` is sent.
* Images use `imageUrl` from the API; if it is `null` or fails to load, a neutral placeholder is shown.
