# CSIT Supplies Management System — Front-end (Demo)

ระบบจัดการวัสดุ ภาควิชาวิทยาการคอมพิวเตอร์และเทคโนโลยีสารสนเทศ ม.นเรศวร

Next.js (App Router) + TypeScript + Tailwind CSS v4 + TanStack Query. Implements FE-01 … FE-14 from
`../docs/05-work-split-and-integration.md` against the contract in `../docs/openapi.yaml`.
Design rationale and tokens: [DESIGN.md](DESIGN.md).

## Setup

```bash
cd web
npm install
cp .env.example .env.local      # already present; edit if the API is elsewhere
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
├─ DESIGN.md, README.md, .env.example, .env.local
├─ vitest.config.mts, eslint.config.mjs, next.config.ts
└─ src/
   ├─ api/
   │  ├─ schema.d.ts         generated from openapi.yaml (do not edit)
   │  ├─ types.ts            friendly aliases of the schema types
   │  ├─ client.ts           central fetch wrapper: base URL, Bearer token, 401 handling, {error:{code,message}} parsing, ApiError
   │  └─ endpoints.ts        one typed function per API endpoint (`api.materials(...)`, ...)
   ├─ lib/                   pure, unit-tested logic
   │  ├─ labels.ts           enum -> Thai labels (the ONLY place enums become text)
   │  ├─ date.ts             Buddhist-era formatting, Bangkok time, relative time, month helpers
   │  ├─ cart.ts             cart rules (BR-2..BR-5), requisition header rules (BR-3), request body builder
   │  ├─ validation.ts       purchase request (BR-10, no past date), stock receipt (BR-14), issued qty (BR-11)
   │  ├─ nav.ts              role menus, route guard rule, notification -> route map
   │  └─ hooks.ts, cn.ts
   ├─ providers/             QueryProvider, AuthProvider, ToastProvider, DraftProvider (cart), Providers
   ├─ components/
   │  ├─ ui/                 Button, Field (TextField/SelectField/TextAreaField), Card, StatusBadge, Modal+ConfirmModal, Tabs, Pagination, Feedback (Spinner/EmptyState/ErrorState/Alert)
   │  ├─ AppShell.tsx        header, role menu, mobile menu, logout
   │  ├─ AuthGate.tsx        route guard
   │  ├─ NotificationBell.tsx   C-01
   │  └─ MaterialCard.tsx
   ├─ features/              screens (client components), one folder per area
   │  ├─ auth/ (S-01)  requisitions/ (S-02, S-03, S-04, S-07)  purchase/ (S-05, S-06, S-08)  stock/ (S-10)  reports/ (S-09)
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
| `/requisitions/new` | REQUESTER | S-02 `NewRequisitionScreen` | `GET /rooms`, `/categories`, `/materials?q&categoryId&sort&page&pageSize` |
| `/requisitions/new/review` | REQUESTER | S-03 `ReviewScreen` | `GET /rooms`, `POST /requisitions` |
| `/requisitions/mine` | REQUESTER | S-04 `MyRequisitionsScreen` | `GET /requisitions/mine` |
| `/requisitions/{id}` | REQUESTER | S-04 `MyRequisitionDetailScreen` | `GET /requisitions/{id}`, `POST /requisitions/{id}/cancel` |
| `/purchase-requests/new[?materialId=]` | REQUESTER | S-05 `PurchaseRequestFormScreen` | `GET /materials`, `POST /purchase-requests` |
| `/purchase-requests/mine` | REQUESTER | S-06 `MyPurchaseRequestsScreen` | `GET /purchase-requests/mine` |
| `/officer/requisitions` | OFFICER | S-07 `OfficerRequisitionsScreen` | `GET /requisitions?month&requester&location&number&status` |
| `/officer/requisitions/{id}` | OFFICER | S-07 `OfficerRequisitionDetailScreen` | `GET /requisitions/{id}`, `GET /materials`, `POST …/acknowledge`, `POST …/prepare` |
| `/officer/purchase-requests` | OFFICER | S-08 `OfficerPurchaseRequestsScreen` | `GET /purchase-requests?status` |
| `/officer/purchase-requests/{id}` | OFFICER | S-08 `OfficerPurchaseRequestDetailScreen` | `GET /purchase-requests/{id}`, `PATCH /purchase-requests/{id}/status` |
| `/officer/stock[?receiveMaterialId=]` | OFFICER | S-10 `StockScreen` | `GET /materials`, `/categories`, `POST /stock-receipts`, `GET /stock-receipts?materialId` |
| `/officer/reports/monthly` | OFFICER | S-09 `MonthlyReportScreen` | `GET /reports/monthly?year&month` |
| (top bar) | any | C-01 `NotificationBell` | `GET /notifications` (30 s + route change), `POST /notifications/{id}/read` |
| (top bar, officer) | OFFICER | pending-count badge on the menu | `GET /requisitions?status=PENDING&pageSize=1` (30 s) |

## State and data fetching

* **Server state**: TanStack Query. Query keys are rooted by resource (`["requisitions", …]`, `["materials", …]`, `["purchase-requests", …]`, `["stock-receipts", …]`, `["reports", …]`, `["notifications"]`) so a mutation can invalidate a whole family.
* **Polling**: `NotificationBell` uses `refetchInterval: 30_000` and also refetches on every pathname change. When a *new* notification id appears, it invalidates `requisitions`, `purchase-requests`, `materials` and `stock-receipts` so the open page stays consistent.
* **After mutations**: submit/cancel/acknowledge/prepare/done/receive invalidate the affected families and update the detail cache from the response. 409 responses show the server's Thai message and reload the resource.
* **Requisition draft** (type, room/other location/official task, purpose, cart): React context `DraftProvider` mounted in `(app)/layout.tsx`; mirrored to `sessionStorage` (`csit_requisition_draft`) so it survives S-02 ↔ S-03 navigation and a refresh; cleared on successful submit and on logout.
* **Everything is client-rendered** (auth token lives in `localStorage`); pages in `src/app` are thin wrappers around `"use client"` feature screens. Pages using `useSearchParams` are wrapped in `<Suspense>`.

## Auth flow

1. `POST /auth/login` → `localStorage["csit_token"] = token`, user kept in `AuthProvider`, redirect to the role home (REQUESTER → `/requisitions/new`, OFFICER → `/officer/requisitions`).
2. On every page load `AuthProvider` calls `GET /auth/me` when a token exists. Failure → token removed, status `anon`.
3. `api/client.ts` attaches `Authorization: Bearer <token>`. Any **401** (except the login call itself, which returns `INVALID_CREDENTIALS`) clears the token and calls the handler registered by `AuthProvider`, which resets the query cache and redirects to `/login`.
4. `AuthGate` (in `(app)/layout.tsx`) is the route guard: anonymous → `/login`; a requester opening an `/officer/**` URL (or an officer opening a requester URL) is redirected to their own home page.
5. Logout: remove token, clear the query cache and the draft, go to `/login` (there is no logout endpoint in the demo).

Errors: `ApiError { status, code, message, details[], items[] }`. `details` map to form fields (400), `items` carries the latest `available` for `INSUFFICIENT_AVAILABLE` (409). Network failures become `ApiError(status 0, NETWORK_ERROR)` with a Thai message.

## Testing

```bash
npm test                # 190+ tests, ~10 s
npm run test:coverage
```

* Vitest + React Testing Library in jsdom. `next/navigation` is mocked globally (`src/test/navigation-mock.ts`, controlled through `navState` / `router`). `fetch` is stubbed per test with `mockFetch({ "GET /materials": {...} })` (`src/test/utils.tsx`), no network.
* Unit: enum labels, Buddhist-era dates, API client (token header, 401 handling, error parsing, query string), cart rules BR-2..BR-5, requisition header BR-3, purchase request validation (BR-10, no past `neededDate`), stock receipt BR-14, issued quantity BR-11, nav/route guard rules.
* Component/screen: `StatusBadge`, `ConfirmModal`, `NotificationBell` (badge, list, mark read + navigation for the 6 types, 30 s polling, refetch on route change), `MaterialCard` (out-of-stock disables add), login + route guard + menus per role, S-02 (search/filter/sort, cart merge, max available, BR-3), S-03 (409 highlight, 400), requisition detail button visibility per status for requester and officer (acknowledge/prepare/cancel flows incl. 409), purchase request form (`?materialId=` prefill, autocomplete, confirm modal, no past date), officer lists/filters, stock receive modal, monthly report (including the empty state "ไม่พบรายการเบิกในเดือนที่เลือก").

## Selectors for system tests (Playwright)

All interactive/key elements have a stable `data-testid` (and visible Thai labels / ARIA roles). Prefer these:

| Area | Selectors |
|---|---|
| Login (S-01) | `login-email`, `login-password`, `login-submit`, `login-error`, `demo-account-requester1` / `demo-account-requester2` / `demo-account-officer` (fill the form) |
| Shell | `main-nav`, `nav-new-requisition`, `nav-my-requisitions`, `nav-new-purchase`, `nav-my-purchases`, `nav-officer-requisitions`, `nav-officer-purchases`, `nav-officer-stock`, `nav-officer-report`, `pending-count`, `user-name`, `logout`, mobile: `menu-toggle`, `mobile-nav`, `logout-mobile` |
| Bell (C-01) | `notification-bell` (button; aria-label has the unread count), `notification-badge`, `notification-panel`, `notification-item` (`data-read="true|false"`), `notification-empty` |
| Toast | `toast` (`data-kind="success|error|info"`), `toast-region` |
| Confirm modal | `confirm-modal`, `confirm-modal-confirm`, `confirm-modal-cancel`, `confirm-modal-backdrop`; role `dialog` |
| S-02 | `type-room`, `type-official`, `room-select` (value = room id or `OTHER`), `other-location`, `official-task`, `material-search`, `category-select`, `sort-select` (`name`/`frequency`), `material-list`, `material-card` (`data-code="ST-001"`), `material-name`, `material-balance`, `material-available`, `out-of-stock-badge`, `purchase-link`, `qty-input`, `add-to-cart`, `qty-error`, `in-cart-note`; cart: `cart`, `cart-toggle` (mobile), `cart-line` (`data-material-id`), `cart-qty-{materialId}`, `cart-remove-{materialId}`, `cart-line-error`, `cart-count`, `cart-total`, `cart-empty`, `go-review`; field errors `error-room-select`, `error-other-location`, `error-official-task` |
| S-03 | `review-type`, `review-location`, `review-purpose`, `review-row` (`data-conflict`), `conflict-note`, `review-qty-{materialId}`, `review-remove-{materialId}`, `review-conflict`, `review-errors`, `review-edit`, `review-submit` |
| S-04 | list: `requisition-table`, `requisition-row` (`data-number`, `data-status`), `requisition-link`; detail: `req-number`, `status-badge` (`data-status`), `timeline`, `timeline-submitted|ack|prepared|cancelled` (`data-tone`), `items-table`, `item-row`, `requested-qty`, `issued-qty`, `cancel-requisition`, `cancel-notice` |
| S-07 | list: `tab-PENDING|ACKNOWLEDGED|PREPARED|CANCELLED|ALL`, `filter-month`, `filter-requester`, `filter-location`, `filter-number`, `requisition-list`; detail: `issued-qty-{materialId}`, `issued-qty-error`, `current-balance`, `acknowledge`, `prepare`, `ack-summary`, `status-notice`, row `data-short` |
| S-05 | `mode-existing`, `mode-new`, `material-autocomplete`, `autocomplete-option` (`data-material-id`), `selected-material`, `clear-material`, `pr-material-name`, `pr-spec`, `pr-unit`, `pr-quantity`, `pr-needed-date`, `pr-reason`, `pr-submit`, `pr-summary`; errors `error-pr-*` |
| S-06 / S-08 | `purchase-table`, `purchase-row` (`data-status`), `tab-PENDING|ALL`, detail: `pr-requester`, `pr-material`, `go-receive`, `mark-done`, `status-notice` |
| S-10 | `tab-balance`, `tab-history`, `stock-search`, `stock-category`, `stock-table`, `stock-row` (`data-code`, `data-zero`), `stock-balance`, `stock-available`, `stock-reserved`, `receive-{code}` (e.g. `receive-PP-001`), `receive-open`, `receive-modal`, `receive-material`, `receive-quantity`, `receive-date`, `receive-note`, `receive-submit`, `receive-cancel`, `history-table`, `history-row`, `history-material` |
| S-09 | `month-picker`, `month-prev`, `month-next`, `month-select` (1–12), `year-select` (value = Gregorian year, label = พ.ศ.), `report-summary`, `summary-row` (`data-code`), `carried-over`, `received`, `issued`, `closing`, `report-requisitions`, `report-requisition-row` (`data-number`), `report-requisition-link`, `report-empty` |
| Generic | `loading`, `empty-state`, `error-state`, `page-title`, pagination `page-prev`, `page-next`, `page-info` |

## Notes for integration

* Dates in `<input type="date">` are shown in the browser's locale (e.g. `mm/dd/yyyy`); the value sent to the API is always `YYYY-MM-DD`. Everywhere else dates are displayed in พ.ศ.
* `GET /materials` is called with `pageSize=100` for "all materials" (officer detail balance column, stock receive dropdown, purchase-request prefill). Max page size in the contract is 100, which covers the demo catalogue.
* Receipt dates: when the chosen date is today, `receivedAt: null` is sent (server uses "now"); for past dates `YYYY-MM-DDT12:00:00+07:00` is sent.
* Images use `imageUrl` from the API; if it is `null` or fails to load, a neutral placeholder is shown.
