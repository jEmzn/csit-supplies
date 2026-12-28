# CSIT Supplies Management System: Back-end (demo)

NestJS 11, TypeScript, Prisma 6, SQLite, JWT, bcrypt and zod.
It implements every endpoint in [`../docs/openapi.yaml`](../docs/openapi.yaml), which is the source of truth. The domain names come from [`../docs/01-domain.md`](../docs/01-domain.md).

- API base URL: `http://localhost:3000/api/v1`
- Material images: `http://localhost:3000/static/materials/{code}.jpg`. They sit outside the `/api/v1` prefix.

## Quick start

```bash
cd server
npm install              # also runs `prisma generate`
cp .env.example .env     # required once: .env is not in git
npm run db:reset         # create/migrate prisma/dev.db and load the seed data
npm run start:dev        # http://localhost:3000/api/v1 (watch mode)
```

Production-style run: `npm run build && npm run start`.

Image uploads are decoded by Sharp. The macOS development server uses the built-in `sips` for additional formats such as HEIC and BMP. The server Docker image includes ImageMagick for those formats. For a native Linux server, provide ImageMagick's `convert` command with the required image codecs to enable the same fallback.

### Demo accounts (password `demo1234` for all)

| Email | Role | Name |
|---|---|---|
| `requester1@demo.local` | REQUESTER | อ.สมชาย ใจดี |
| `requester2@demo.local` | REQUESTER | อ.สมหญิง รักเรียน |
| `officer@demo.local` | OFFICER | คุณมานี มีของ |
| `courier1@demo.local` | COURIER | คุณสมศักดิ์ ส่งไว |
| `courier2@demo.local` | COURIER | คุณวันดี ถึงที่ |
| `head@demo.local` | HEAD | ผศ.ดร.วิชัย นำทีม |

Run `npm run db:reset` before every demo. It restores the data in 04-data-model §4. After it runs, ST-001 is 30/28, PP-001 is 0/0, and the next requisition number is `REQ-202612-0002`.

## Environment (`.env`)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `JWT_SECRET` | `change-me-demo-secret` | HMAC secret for the JWTs. Tokens last 8 h and carry the payload `{ sub, role }`. |
| `DATABASE_URL` | `file:./dev.db` | SQLite file, relative to `prisma/schema.prisma`, so the DB lives at `prisma/dev.db` |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed origin. You can give several, separated by commas. |
| `PUBLIC_BASE_URL` | *(empty)* | Optional. Sets the base used to build absolute `imageUrl`s. When empty, the base comes from the request `Host`. |

## Scripts

| Script | What it does |
|---|---|
| `npm run start:dev` | Nest in watch mode |
| `npm run build` / `npm run start` | Compile to `dist/` and run `node dist/main.js` |
| `npm run db:reset` | Runs `prisma migrate deploy`, which creates the DB if needed and applies migrations. Then it seeds. The seed **wipes every table**, resets the autoincrement counters and inserts the 04 §4 data with fixed ids. |
| `npm run db:seed` | Seed only (same wipe and insert) |
| `npm run db:migrate` | `prisma migrate dev`, for schema changes during development |
| `npm test` | Unit tests (Jest) |
| `npm run test:e2e` | E2E tests (Jest + supertest) against `prisma/test.db` |
| `npm run test:cov` | Unit + e2e with a combined coverage report in `coverage/` |
| `npm run lint` / `npm run typecheck` / `npm run format` | ESLint, `tsc --noEmit`, Prettier |
| `npm run images:generate` | Regenerates the placeholder JPGs in `static/materials/` with `sharp`. The JPGs are already committed. |

> `db:reset` deliberately avoids `prisma migrate reset`. Prisma refuses to run that command when an AI agent invokes it. `migrate deploy` plus the idempotent seed gives the same result for this demo.

## Architecture

```
src/
├── main.ts                 bootstrap (loads .env, listens on PORT)
├── app.setup.ts            shared HTTP pipeline: /api/v1 prefix, CORS, /static, global filter
├── app.module.ts
├── config/app.config.ts    env → typed config
├── prisma/                 PrismaService (global), Db/Tx types
├── auth/                   login, /auth/me, JwtAuthGuard + RolesGuard (global), @Public/@Roles/@CurrentUser
├── catalog/                GET /categories, GET /rooms
├── stock/                  StockService + stock.calc.ts (the ONLY balance/available computation, BE-05)
├── materials/              GET /materials (search, filter, sort, pagination), officer create/edit/archive, images
├── requisitions/           create / mine / list / detail / location / cancel / acknowledge / prepare, PDF, signatures
│   ├── requisition-number.ts   REQ-YYYYMM-NNNN (BR-7)
│   ├── requisition-status.ts   transition table + 409 messages
│   ├── requisition-transition.ts  conditional status update, shared with deliveries/
│   ├── requisition-documents.service.ts, requisition-pdf.ts  PDF and signatures
│   ├── requisition.rules.ts    BR-3 location and BR-D delivery rules, BR-11 acknowledge validation, `location` text
│   ├── requisition.schemas.ts  zod request schemas (BR-2, BR-4)
│   └── requisition.mapper.ts   entity → contract DTO
├── deliveries/             courier jobs (queue, accept, release, start, deliver), evidence photos
├── purchase-requests/      F2 (create, mine, list, detail, cancel, PATCH status, auto requisition)
├── stock-receipts/         F6 (create, list) + received-at.ts (BR-14)
├── notifications/          NotificationsService (notifyOfficers / notifyCouriers / notifyUser), message templates, GET + read
├── reports/                GET /reports/monthly + monthly-report.calc.ts (01-domain §3.4)
└── common/
    ├── errors/             AppException, ErrorCode, AllExceptionsFilter
    ├── validation/         ZodValidationPipe, Thai zod messages, shared query schemas
    ├── time/bangkok.ts     Asia/Bangkok helpers (+07:00 output, month ranges, "today")
    ├── http/               pagination, ParseIdPipe (non-numeric id → 404), absolute URLs
    └── collation.ts        name ordering (A→Z then ก→ฮ, Thai leading vowels handled)
prisma/
├── schema.prisma, migrations/
├── seed-data.ts            seedDatabase(): 04 §4 data (also used by the e2e tests)
└── seed.ts
static/materials/*.jpg      placeholder images served at /static/materials/*
test/                       e2e specs + helpers (real Nest app, separate DB)
```

### Request pipeline

1. **`JwtAuthGuard`** is global and runs first. It needs `Authorization: Bearer <jwt>`. The exceptions are `POST /auth/login` and `GET /materials/:id/image`, which are marked `@Public()`. The guard checks the token and loads the user from the DB. A missing, invalid or expired token, or a deleted user, gets **401 `UNAUTHORIZED`**.
2. **`RolesGuard`** is global and runs second. It enforces `@Roles('REQUESTER' | 'OFFICER' | 'COURIER')` and answers **403 `FORBIDDEN`** when the role doesn't match.
3. **`ZodValidationPipe`** validates body and query against zod schemas. A failure gives **400 `VALIDATION_ERROR`**, with `details: [{ field: 'items[0].requestedQty', message }]` and Thai messages.
4. Services throw **`AppException`**, which already carries the contract body.
5. **`AllExceptionsFilter`** is global and turns *everything* into `{ "error": { "code", "message", "details?", "items?" } }`:
   - `AppException` passes through as-is.
   - Nest `HttpException`s are mapped by status. An unknown route becomes 404 `NOT_FOUND`, malformed JSON becomes 400 `VALIDATION_ERROR`, and so on.
   - Anything else becomes 500 `INTERNAL_ERROR`. It is logged and the details are hidden from the client.

### Stock: `StockService`

`balance` and `available` are **never stored**. `StockService.getStockSummary(materialIds?, tx?)` loads opening stock, receipt sums and requisition items, then calls the pure `computeStockFigures()`:

```
balance   = opening + Σ receipts − Σ issuedQty   (status ∈ ISSUED_STATUSES: ACKNOWLEDGED, PREPARED,
                                                    ASSIGNED, OUT_FOR_DELIVERY, DELIVERED)
reserved  = Σ requestedQty                        (status = PENDING)
available = balance − reserved
```

`GET /materials` and `POST /requisitions` use this function. Create calls it with the transaction client. Cancelling restores `available` automatically, because a CANCELLED requisition counts towards neither sum.

### Dates and time zone

- Each module builds its responses explicitly through a mapper. Every `...At` field is formatted by `toBangkokIso()` as `2026-12-06T09:30:00+07:00`.
- Month boundaries are `[1st 00:00, next 1st 00:00)` in **Asia/Bangkok**, a fixed UTC+7. They are used for requisition numbers, `GET /requisitions?month=`, the monthly report, the "neededDate not in the past" check and the "receivedAt not in the future" check.
- `neededDate` is stored as a plain `YYYY-MM-DD` string, so it never shifts with the time zone.

## Business rules: where they are enforced

| Rule | Enforcement |
|---|---|
| **BR-1** Only REQUESTER may create or cancel requisitions and create purchase requests | `@Roles('REQUESTER')` on those routes, enforced by `RolesGuard` (403). The officer routes use `@Roles('OFFICER')`. |
| **BR-2** Quantities are integers ≥ 1 | `positiveInt()` in `common/validation/common-schemas.ts`, used by the requisition, purchase-request and stock-receipt schemas (400) |
| **BR-3** ROOM_ACTIVITY needs `roomId` or `otherLocation`, and `roomId` wins if both come. OFFICIAL needs nothing more. Fields that don't apply to the type are stored as null. | `resolveLocation()` in `requisitions/requisition.rules.ts` (400, field `otherLocation`) |
| **BR-4** A material appears at most once per requisition | `superRefine` in `createRequisitionSchema` (400 `items[i].materialId`), plus a DB unique key on `(requisitionId, materialId)` |
| **BR-5** A request may not exceed `available` | Checked on create (see BR-6). Materials with `available = 0` are still listed. |
| **BR-6** Re-check `available` inside a transaction. On failure answer 409 and save nothing. | `RequisitionsService.create()`: `StockService.runExclusive()` serialises stock-reserving work, then `prisma.$transaction` recomputes `available` with the tx client. If any item is short it throws **409 `INSUFFICIENT_AVAILABLE`** with *every* short item in `error.items`, and the transaction rolls back. |
| **BR-7** `REQ-YYYYMM-NNNN`, unique, restarting each (Bangkok) month | `nextRequisitionNumber()` in `requisition-number.ts`, called inside the same transaction, which reads the last number with that prefix. Backed by a unique index on `number`. |
| **BR-8** New requisitions and purchase requests start as `PENDING` | Set explicitly in the create services (DB default as well) |
| **BR-9** Requesters only see their own data | `getForUser()` in the requisition and purchase-request services returns 404 for other people's records. `/mine` lists filter by `requesterId`. Notifications are always filtered by `userId`, and marking someone else's notification gives 404. |
| **BR-10** Purchase request needs `materialId` or `materialName`, and `materialId` wins | `createPurchaseRequestSchema` (400). `PurchaseRequestsService.create()` copies the name and unit from the material. |
| **BR-11** Acknowledging means issuing: record `issuedQty` for **every** item, 0 ≤ issuedQty ≤ requestedQty | `validateAcknowledgeItems()` in `requisition.rules.ts` (400). `RequisitionsService.acknowledge()` saves the quantities in one transaction, and `balance` drops because it is computed. |
| **BR-12** The owner may cancel only while `PENDING`, and `available` comes back at once | `RequisitionsService.cancel()`: non-owner gets 404, wrong status gets 409 |
| **BR-13** Prepare only from `ACKNOWLEDGED`, and stock is not touched | `RequisitionsService.prepare()`. Stock is unchanged because PREPARED counts the same as ACKNOWLEDGED. The delivery statuses do too (BR-D8). |
| **BR-14** Receipt quantity ≥ 1, `receivedAt` not in the future | `createStockReceiptSchema` and `resolveReceivedAt()` in `stock-receipts/received-at.ts`. `null` means now, and a date-only value for today also means now. |
| **BR-15** A purchase request for a catalogue material must ask for more than `available` | `PurchaseRequestsService.create()` (400) |
| **BR-16** The owner may cancel a purchase request only while `PENDING` | `PurchaseRequestsService.cancel()` (409) |
| **BR-D1 to BR-D9** Delivery rules, see [`process.md`](../docs/feat-delivery/p3/process.md) §4 | `resolveDelivery()` in `requisition.rules.ts`, `DeliveriesService` and `deliveries/delivery.rules.ts` |
| **Status transitions** | `REQUISITION_TRANSITIONS` and `assertTransition()` in `requisition-status.ts` give 409 `INVALID_STATUS_TRANSITION` with a Thai reason. Updates are conditional (`updateMany where { id, status: from }`), so when two clicks arrive at once only one succeeds. Purchase requests go `PENDING → IN_PROGRESS → DONE`; skipping a step or repeating one gets 409. `DONE` also needs enough `available` stock, and creates a PENDING requisition for the requester. |
| **Notifications** (10 types) | Created inside the same transaction as the action that triggers them, through `NotificationsService.notifyOfficers()` (one row per OFFICER), `notifyCouriers()` or `notifyUser()`. The message templates are in `notification-messages.ts`. |
| **Monthly report** (01 §3.4) | Pure `computeMonthlySummary()` in `reports/monthly-report.calc.ts`, where issuedAt = `acknowledgedAt` and only requisitions in `ISSUED_STATUSES` count. Opening stock recorded inside the month counts as `received`. |
| **Sorting** (FR-05) | `sortMaterials()` in `materials/material-sort.ts`. `frequency` counts the current user's RequisitionItems with `issuedQty > 0`, highest first, and breaks ties by name. |

## Tests

```bash
npm test            # unit tests
npm run test:e2e    # e2e (creates/migrates prisma/test.db, each spec file re-seeds it)
npm run test:cov    # both + coverage report (coverage/lcov-report/index.html)
```

**Unit tests** (`src/**/*.spec.ts`) cover the pure business logic:
- the stock formulas, including the full 01-domain §3.2 "knife" table
- `StockService` wiring and serialisation
- requisition numbers, including month rollover and Bangkok boundaries
- every status transition
- BR-2, BR-3, BR-4, BR-10, BR-11 and BR-14 validation
- the monthly report maths for Sep–Dec 2026
- frequency and name sorting
- notification texts
- delivery queue order and evidence rules
- the error filter and the validation pipe

**E2E tests** (`test/*.e2e-spec.ts`) boot the real `AppModule` with the same `configureApp()` as `main.ts`. They run against `prisma/test.db` and use supertest. They cover:
- logging in, and 401/403/404 cases
- the 3 requisition location variants, the 400 and 409 cases, and a concurrent race for the last IT-003
- acknowledging, where balance drops and a partial issue returns the difference to available
- prepare and cancel, where available is restored, plus racing clicks
- the purchase-request flow, including BR-15, cancelling, and the automatic requisition
- stock receipts, including a future date getting 400
- deliveries: queue, two couriers racing for one job, release, start date, evidence photos
- the requisition PDF and its stored signatures
- the notification types with their exact messages, unread counts and read status
- monthly reports for Sep, Oct, Nov and Dec 2026, checked against 04 §4.4
- CORS headers and the static images
