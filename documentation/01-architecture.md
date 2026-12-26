# 01 — สถาปัตยกรรมระบบ

## 1. ภาพรวม

ระบบเป็น 2 โปรเจกต์ที่คุยกันผ่าน REST/JSON ตาม contract ใน [`../docs/openapi.yaml`](../docs/openapi.yaml)
(และ [03-api-contract](../docs/03-api-contract.md)) โดยมี Playwright ชุดที่ 3 (`e2e/`) ขับทั้งสองฝั่งพร้อมกันเพื่อทดสอบระบบจริง

```mermaid
flowchart LR
  subgraph Browser["Browser (ผู้เบิก / เจ้าหน้าที่ / ผู้จัดส่ง)"]
    UI["React UI<br/>(Next.js client components)"]
    LS[("localStorage<br/>csit_token")]
    SS[("sessionStorage<br/>csit_requisition_draft")]
    UI --- LS
    UI --- SS
  end

  subgraph Web["web/ — Next.js 16 (port 5173)"]
    Pages["App Router pages<br/>src/app/**"]
    Feat["features/* + components/*<br/>TanStack Query + providers"]
    Pages --> Feat
  end

  subgraph Api["server/ — NestJS 11 (port 3000)"]
    Guards["JwtAuthGuard → RolesGuard"]
    Ctrl["Controllers + ZodValidationPipe"]
    Svc["Services (business rules)"]
    Stock["StockService<br/>(balance / available)"]
    Filter["AllExceptionsFilter"]
    Static["/static/materials/*.jpg"]
    Guards --> Ctrl --> Svc --> Stock
    Ctrl -. error .-> Filter
  end

  DB[("SQLite<br/>server/prisma/dev.db<br/>via Prisma 6")]

  Browser -- "HTML/JS (GET /…)" --> Web
  UI -- "fetch /api/v1/* (JSON + Bearer JWT)" --> Api
  UI -- "รูปวัสดุ" --> Static
  Svc --> DB
  Stock --> DB
```

ข้อสังเกตสำคัญ

- Next.js ในโปรเจกต์นี้ใช้เป็น **client-side app** ทั้งหมด (ทุก screen เป็น `"use client"`, auth อยู่ใน `localStorage`,
  `next.config.ts` ไม่เปิดฟีเจอร์ cache ฝั่ง server) — Next.js ไม่เรียก DB เอง และไม่มี API route ของตัวเอง
- เบราว์เซอร์เรียก NestJS ตรง ๆ ข้าม origin (5173 → 3000) จึงต้องมี **CORS** (`CORS_ORIGIN`, ค่าเริ่มต้น `http://localhost:5173`)
- `balance` และ `available` **ไม่ถูกเก็บในตาราง** คำนวณใหม่ทุกครั้งที่ query ผ่าน `StockService` (ดู [02-backend.md](02-backend.md) §3)

## 2. Request lifecycle (ฝั่ง NestJS)

ลำดับการทำงานของ 1 request (ตัวอย่าง `POST /api/v1/requisitions`)

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant E as Express (CORS, static, JSON body)
  participant G1 as JwtAuthGuard (global)
  participant G2 as RolesGuard (global)
  participant P as ZodValidationPipe
  participant C as RequisitionsController
  participant S as RequisitionsService
  participant ST as StockService
  participant DB as Prisma / SQLite
  participant F as AllExceptionsFilter

  B->>E: POST /api/v1/requisitions + Authorization: Bearer JWT
  E->>G1: canActivate
  Note over G1: @Public()? → ข้าม<br/>verify JWT, โหลด user จาก DB → req.user<br/>ไม่ผ่าน → 401 UNAUTHORIZED
  G1->>G2: canActivate
  Note over G2: @Roles('REQUESTER') ไม่ตรง → 403 FORBIDDEN (BR-1)
  G2->>P: transform(body)
  Note over P: zod schema ชั้นที่ 1 (shape, BR-2, BR-4)<br/>ผิด → 400 VALIDATION_ERROR + details[]
  P->>C: create(body, user)
  C->>S: create(user, input)
  S->>DB: เช็ควัสดุ/ห้องมีจริง, BR-3 resolveLocation
  S->>ST: runExclusive(...) (คิวใน process)
  ST->>DB: $transaction: อ่าน stock ล่าสุด → ตรวจ available (BR-6)
  Note over S,DB: ไม่พอ → 409 INSUFFICIENT_AVAILABLE (rollback)<br/>พอ → ออกเลข REQ-YYYYMM-NNNN, insert, notify officers
  S-->>B: 201 Requisition (JSON)
  Note over F: exception ใด ๆ ที่ throw ระหว่างทาง ถูกแปลงเป็น<br/>{ error: { code, message, details?, items? }} ที่นี่
```

องค์ประกอบ (ลงทะเบียนใน `server/src/app.setup.ts` และ `auth/auth.module.ts`)

| ขั้น | ไฟล์ | หน้าที่ |
|---|---|---|
| Global prefix / CORS / static / filter | `server/src/app.setup.ts` (`configureApp`) | ตั้ง prefix `api/v1`, เปิด CORS, เสิร์ฟ `/static/*`, ผูก `AllExceptionsFilter` — ใช้ร่วมกันระหว่าง `main.ts` และ e2e test เพื่อให้ pipeline เหมือนกัน |
| Guard 1 | `server/src/auth/jwt-auth.guard.ts` | ทุก endpoint ต้องมี Bearer token ยกเว้น `@Public()` (`POST /auth/login` และ `GET /materials/:id/image`) |
| Guard 2 | `server/src/auth/roles.guard.ts` | บังคับ `@Roles(...)` → 403 |
| Pipe | `server/src/common/validation/zod-validation.pipe.ts` | แปลง zod issue เป็น `details: [{field, message}]` |
| Controller | `server/src/<module>/*.controller.ts` | บาง ๆ แค่ผูก route + pipe + เรียก service |
| Service | `server/src/<module>/*.service.ts` | business rule + Prisma |
| Filter | `server/src/common/errors/all-exceptions.filter.ts` | ทุก error ออกเป็นรูปแบบเดียวกัน, 5xx ถูก log และซ่อนรายละเอียด |

## 3. Auth flow (JWT ใน `localStorage` key `csit_token`)

```mermaid
sequenceDiagram
  autonumber
  participant U as ผู้ใช้
  participant W as Web (AuthProvider / api client)
  participant A as API
  participant LS as localStorage

  U->>W: กรอกอีเมล + รหัสผ่านที่ /login
  W->>A: POST /auth/login {email, password}
  Note over A: bcrypt.compare กับ passwordHash<br/>sign JWT {sub: userId, role} อายุ 8 ชม.
  A-->>W: 200 {token, user}
  W->>LS: setItem("csit_token", token)
  W->>U: redirect ไปหน้าแรกตาม role (HOME_BY_ROLE)

  Note over W,A: ทุก request ถัดไป
  W->>A: Authorization: Bearer <token>
  A-->>W: 200 / error

  Note over U,W: เปิด/refresh หน้าเว็บ
  W->>LS: getItem("csit_token")
  alt ไม่มี token
    W->>U: status = anon → redirect /login
  else มี token
    W->>A: GET /auth/me
    A-->>W: user  (หรือ 401)
  end

  Note over W,A: ถ้า API ตอบ 401 (token หมดอายุ/ผู้ใช้ถูกลบ)
  A-->>W: 401 UNAUTHORIZED
  W->>LS: removeItem("csit_token") + ล้าง query cache + draft
  W->>U: redirect /login
```

จุดที่เกี่ยวข้อง

- ฝั่ง API: `server/src/auth/` — `AuthService.login` (bcryptjs), `JwtAuthGuard` (ตรวจ token แล้ว **โหลด user จาก DB ทุก request** จึงรู้ทันทีถ้า user ถูกลบ), payload = `{ sub, role }`, `expiresIn: '8h'` (`config/app.config.ts`)
- ฝั่ง web: `web/src/api/client.ts` (`TOKEN_KEY = "csit_token"`, แนบ header, จัดการ 401 กลาง), `web/src/providers/AuthProvider.tsx`, route guard `web/src/features/auth/AuthGate.tsx`
- `POST /auth/login` ส่ง `skipAuthRedirect` เพื่อให้รหัสผ่านผิด (401 `INVALID_CREDENTIALS`) แสดง error ใต้ฟอร์ม ไม่ใช่ logout
- การเก็บ token ใน `localStorage` เลือกเพราะเป็น demo และ FE/BE ต่าง origin (ไม่ใช้ cookie) — ไม่เหมาะกับระบบ production ที่ต้องกัน XSS ขั้นสูง

## 4. เทคโนโลยีและเหตุผล

| ส่วน | เทคโนโลยี | เหตุผล |
|---|---|---|
| Back-end | NestJS 11 + TypeScript | โครงสร้าง module/guard/pipe/filter ชัด เหมาะแยกความรับผิดชอบเป็น module ตามโดเมน และทดสอบด้วย `@nestjs/testing` ได้ง่าย |
| ORM / DB | Prisma 6 + SQLite | demo ไม่ต้องติดตั้ง DB server; `migrate deploy` + seed ได้ใน 1 คำสั่ง; type-safe; ข้อจำกัดคือ SQLite เป็น single-writer และเก็บ enum เป็น TEXT (ดู concurrency ใน [02-backend.md](02-backend.md) §5) |
| Validation | zod 4 (`ZodValidationPipe`) | schema เดียวได้ทั้ง type และ validation, ข้อความ error ภาษาไทยตั้ง global ได้ (`zod-setup.ts`), แปลงเป็นรูป `details[]` ตาม contract |
| PDF / รูป | `pdfmake`, `sharp` | สร้างใบเบิก PDF ภาษาไทยฝั่ง server; ย่อและแปลงรูปที่อัปโหลดเป็น WebP |
| Auth | `@nestjs/jwt` + `bcryptjs` | JWT stateless ไม่ต้องมีตาราง session; bcryptjs เป็น pure JS ไม่ต้อง build native |
| Front-end | Next.js 16 (App Router) + React 19 | file-based routing + route group `(app)` แยก layout ที่ต้อง login; ใช้เป็น client app |
| Styling | Tailwind CSS v4 (tokens ใน `src/styles/tokens.css`) + shadcn/ui | token เดียวใช้ทั้งคลาสและเอกสารดีไซน์ ([web/DESIGN.md](../web/DESIGN.md)) |
| Data fetching | TanStack Query 5 | cache, invalidate หลัง mutation, polling แจ้งเตือน, retry policy |
| Types | `openapi-typescript` สร้าง `src/api/schema.d.ts` จาก `docs/openapi.yaml` | FE ผูก type กับ contract โดยตรง (`npm run gen:api`) |
| ทดสอบ BE | Jest + ts-jest + supertest | unit (`src/**/*.spec.ts`) และ e2e บน SQLite แยกไฟล์ (`prisma/test.db`) |
| ทดสอบ FE | Vitest + Testing Library + jsdom | เร็ว, mock API ระดับ fetch/endpoints |
| ทดสอบระบบ | Playwright (Chromium) | ขับ UI + API จริงพร้อมกัน บันทึก trace/video |
| ฟอนต์ | Sarabun (Google Fonts ผ่าน `next/font`) | อ่านภาษาไทยชัด |

## 5. Port และการตั้งค่า

| ตัวแปร | อยู่ที่ | ค่าเริ่มต้น | ความหมาย |
|---|---|---|---|
| `PORT` | `server/.env` | `3000` | พอร์ต API (prefix `/api/v1`) |
| `JWT_SECRET` | `server/.env` | `change-me-demo-secret` | secret เซ็น JWT (เปลี่ยนถ้าไม่ใช่ demo local) |
| `DATABASE_URL` | `server/.env` | `file:./dev.db` | ไฟล์ SQLite (path เทียบกับ `prisma/schema.prisma` → `server/prisma/dev.db`) |
| `CORS_ORIGIN` | `server/.env` | `http://localhost:5173` | origin ของ FE (คั่น `,` ได้หลายค่า) |
| `PUBLIC_BASE_URL` | `server/.env` | (ว่าง) | base URL ใช้สร้าง `imageUrl` แบบ absolute; ถ้าว่างจะอนุมานจาก request (`common/http/public-url.ts`) |
| `NEXT_PUBLIC_API_BASE_URL` | `web/.env.local` | `http://localhost:3000/api/v1` | base URL ของ API ที่ FE เรียก (ไม่มี `/` ท้าย); ใช้ `http://localhost:4010` เมื่อรัน Prism mock |
| `WEB_URL`, `SLOWMO`, `KEEP_DB` | env ของ `e2e` | `http://localhost:5173`, `0`, – | URL ของเว็บ, หน่วงการกระทำ (ms), `KEEP_DB=1` = ไม่รีเซ็ต DB หลังเทสต์ |

พอร์ต 5173 ถูกตรึงใน `web/package.json` (`next dev -p 5173`) เพราะ CORS ของ BE อนุญาต origin นี้
ค่า config ฝั่ง server อ่านผ่านฟังก์ชัน `appConfig()` ใน `server/src/config/app.config.ts`

## 6. โครงสร้างโฟลเดอร์ทั้งรีโป

```text
app/
├─ docs/                       spec ของระบบ และ diagram
│  ├─ README.md, 01-domain.md, 02-user-flows-and-screens.md,
│  │  03-api-contract.md, 04-data-model.md, 05-work-split-and-integration.md
│  ├─ openapi.yaml             contract กลาง FE↔BE
│  ├─ feat-delivery/           กระบวนการและ diagram ของงานจัดส่ง (ฉบับล่าสุด)
│  └─ diagrams/                swimlane เดิม และบันทึกการพัฒนาระบบจัดส่ง
├─ documentation/              เอกสารระบบฉบับนี้ (ภาษาไทย)
├─ server/                     NestJS + Prisma + SQLite
│  ├─ prisma/
│  │  ├─ schema.prisma         ตารางทั้งหมด (รายละเอียดใน docs/04)
│  │  ├─ migrations/           12 migration ตั้งแต่ 20261206094602_init ถึง 20261222120000_handover_method
│  │  ├─ seed-data.ts          seedDatabase() — ข้อมูลตั้งต้นตาม docs/04 §4
│  │  ├─ seed.ts               entry ของ `npm run db:seed`
│  │  └─ dev.db, test.db       ไฟล์ SQLite (dev / ใช้โดย BE e2e)
│  ├─ scripts/generate-images.ts   สร้างรูป placeholder → static/materials
│  ├─ static/materials/*.jpg   รูปวัสดุ 15 ไฟล์ (เสิร์ฟที่ /static/materials/*)
│  ├─ src/
│  │  ├─ main.ts, app.module.ts, app.setup.ts
│  │  ├─ config/app.config.ts
│  │  ├─ common/               errors/, validation/, http/, time/bangkok.ts, collation.ts
│  │  ├─ prisma/               PrismaService / PrismaModule
│  │  ├─ auth/                 login, me, JwtAuthGuard, RolesGuard, decorators
│  │  ├─ catalog/              GET /categories, /rooms
│  │  ├─ materials/            ค้นหา/กรอง/เรียงวัสดุ, เพิ่ม/แก้ไข/ลบวัสดุ, รูปวัสดุ
│  │  ├─ stock/                StockService + stock.calc (balance/available)
│  │  ├─ requisitions/         ใบเบิก (create/list/detail/location/cancel/acknowledge/prepare), PDF, ลายเซ็น
│  │  ├─ deliveries/           งานจัดส่ง (คิว, รับ/คืนงาน, เริ่ม, ยืนยัน + รูปหลักฐาน)
│  │  ├─ purchase-requests/    คำขอจัดซื้อเพิ่ม + สร้างใบเบิกอัตโนมัติ
│  │  ├─ stock-receipts/       บันทึกรับเข้า
│  │  ├─ notifications/        การแจ้งเตือน 10 แบบ
│  │  └─ reports/              รายงานรายเดือน
│  ├─ test/                    BE e2e (*.e2e-spec.ts, helpers, jest-e2e.config.js)
│  └─ README.md, package.json, jest*.js, .env, .env.example
├─ web/                        Next.js 16 + Tailwind v4 + TanStack Query
│  ├─ src/
│  │  ├─ app/                  App Router: layout.tsx, page.tsx, login/, (app)/** + globals.css
│  │  ├─ features/             auth, requisitions, purchase, stock, reports, deliveries, notifications, status
│  │  │                        (screens + *.test.tsx)
│  │  ├─ components/           layout/ (AppShell, เมนู), patterns/ (dialog, ตาราง, timeline ฯลฯ), ui/shadcn/
│  │  ├─ constants/            ข้อความบนหน้าจอและ label ของ enum
│  │  ├─ providers/            Providers, QueryProvider, AuthProvider, ToastProvider, DraftProvider
│  │  ├─ api/                  client.ts, endpoints.ts, types.ts, schema.d.ts (generated)
│  │  ├─ lib/                  cart, fulfillment, nav, labels, date, validation, hooks, cn
│  │  └─ test/                 setup, fixtures, utils, navigation-mock
│  ├─ DESIGN.md, README.md, .env.example, .env.local
│  └─ vitest.config.mts, next.config.ts, eslint.config.mjs
└─ e2e/                        Playwright system tests
   ├─ playwright.config.ts     webServer 2 ตัว, trace/video on, workers=1
   ├─ global-setup.ts / global-teardown.ts   รัน `npm run db:reset` ใน server
   └─ tests/                   01-auth, 02-requisition-flow, 03-purchase-and-stock,
                               04-monthly-report, 05-general (+ helpers.ts)
```

## 7. หลักการออกแบบที่ตัดสินแล้ว (สรุปจาก docs)

- ยอดคงเหลือ (`balance`) ลดเมื่อเจ้าหน้าที่ **กดรับทราบ** (ตาม `issuedQty`), ยอดที่เบิกได้ (`available`) ลดตั้งแต่ **ส่งใบเบิก** (จอง) และคืนเมื่อยกเลิก · การจัดส่งไม่เปลี่ยนยอดใด ๆ (BR-D8)
- เวลาธุรกิจทั้งหมดใช้ **Asia/Bangkok (UTC+7, ไม่มี DST)** — API ส่งวันที่เป็น ISO-8601 พร้อม `+07:00`, UI แสดงปี พ.ศ.
- ทุก error เป็นรูป `{ "error": { "code", "message", "details?", "items?" } }` และ `message` เป็นภาษาไทย FE แสดงตามที่ได้รับ
