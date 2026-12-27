# เอกสารระบบ CSIT Supplies Management System (Demo)

ระบบจัดการวัสดุ ภาควิชาวิทยาการคอมพิวเตอร์และเทคโนโลยีสารสนเทศ (CSIT) — ระบบ demo สำหรับเก็บ feedback
ผู้ใช้มี 3 บทบาท คือ **ผู้เบิก** (`REQUESTER`), **เจ้าหน้าที่พัสดุ** (`OFFICER`) และ **ผู้จัดส่งวัสดุ** (`COURIER`)
ครอบคลุม flow F1–F6 (ส่งใบเบิก, แจ้งจัดซื้อ, รายงานรายเดือน, รับทราบ/จัดเตรียม, ยกเลิก, คลังวัสดุ) ใบเบิก PDF พร้อมลายเซ็น และงานจัดส่งวัสดุ (UC-10)

## สารบัญเอกสาร

| ไฟล์ | เนื้อหา | ผู้อ่านหลัก |
|---|---|---|
| [01-architecture.md](01-architecture.md) | สถาปัตยกรรมภาพรวม, request lifecycle, auth flow, เหตุผลการเลือกเทคโนโลยี, port/env, โครงสร้างโฟลเดอร์ | ทุกคน |
| [02-backend.md](02-backend.md) | ทุก module ของ NestJS, การคำนวณ balance/available, state machine ใบเบิก, งานจัดส่ง, concurrency, รายงานรายเดือน, error format, seed, ตาราง BR-1..BR-16 และ BR-D1..BR-D10 → โค้ด | นักพัฒนา BE |
| [03-frontend.md](03-frontend.md) | route map, providers, API client, ตะกร้า, role guard, notification polling, labels/วันที่ พ.ศ., component library | นักพัฒนา FE |
| [04-testing.md](04-testing.md) | กลยุทธ์ทดสอบ (unit → BE e2e → FE component → system e2e), วิธีรัน, coverage, Playwright trace/video/report, mapping กับ Integration Checklist | QA / นักพัฒนา |
| [05-user-guide.md](05-user-guide.md) | คู่มือผู้ใช้ทีละขั้นของทั้ง 3 บทบาท | ผู้ใช้ demo |

spec ของระบบอยู่ที่ [`../docs/`](../docs/) (ถ้าไม่ตรงกันให้ยึด `openapi.yaml`) ได้แก่
[README](../docs/README.md), [01-domain](../docs/01-domain.md), [02-user-flows-and-screens](../docs/02-user-flows-and-screens.md),
[03-api-contract](../docs/03-api-contract.md), [openapi.yaml](../docs/openapi.yaml), [04-data-model](../docs/04-data-model.md),
[05-work-split-and-integration](../docs/05-work-split-and-integration.md) และงานจัดส่ง [process.md](../docs/feat-delivery/p3/process.md)
README เฉพาะโปรเจกต์: [server/README.md](../server/README.md), [web/README.md](../web/README.md), [web/DESIGN.md](../web/DESIGN.md)

## Quick start

### สิ่งที่ต้องมี

- Node.js **22** (server/web รองรับ 20+ แต่พัฒนาและทดสอบบน 22) และ npm
- อินเทอร์เน็ตอย่างน้อย 1 ครั้งตอน `next dev` ครั้งแรก เพื่อโหลดฟอนต์ Sarabun (`next/font/google`)
- ไม่ต้องติดตั้งฐานข้อมูล — ใช้ SQLite เป็นไฟล์ `server/prisma/dev.db`
- สำหรับ system e2e: Chromium ของ Playwright (`npx playwright install chromium` ครั้งแรก)

### 1) ติดตั้ง dependency

```bash
cd server && npm install        # postinstall จะรัน prisma generate ให้อัตโนมัติ
cd ../web && npm install
cd ../e2e && npm install && npx playwright install chromium
```

ไฟล์ env **ไม่อยู่ใน git** ต้องคัดลอกเองครั้งแรก ค่าเริ่มต้นใช้งานได้ทันทีบนเครื่อง local

```bash
cp server/.env.example server/.env
cp web/.env.example web/.env.local
```

### 2) สร้าง/รีเซ็ตฐานข้อมูล demo

```bash
cd server
npm run db:reset                # prisma migrate deploy + seed (ลบข้อมูลทุกตารางแล้วใส่ข้อมูลตั้งต้นใหม่)
```

ทำซ้ำได้ทุกเมื่อ เพื่อกลับสู่สถานะตั้งต้นก่อนเริ่ม demo

### 3) เปิด server ทั้งสองตัว (2 terminal)

```bash
# terminal 1 — back-end
cd server && npm run start:dev        # http://localhost:3000/api/v1

# terminal 2 — front-end
cd web && npm run dev                 # http://localhost:5173
```

| รายการ | URL |
|---|---|
| หน้าเว็บ (เริ่มที่ `/login`) | http://localhost:5173 |
| API base | http://localhost:3000/api/v1 |
| รูปวัสดุ (static) | http://localhost:3000/static/materials/ST-001.jpg |

### บัญชี demo (รหัสผ่านทุกบัญชี `demo1234`)

| อีเมล | ชื่อ | บทบาท | หน้าแรกหลัง login |
|---|---|---|---|
| `requester1@demo.local` | อ.สมชาย ใจดี | ผู้เบิก (`REQUESTER`) | `/requisitions/new` |
| `requester2@demo.local` | อ.สมหญิง รักเรียน | ผู้เบิก (`REQUESTER`) | `/requisitions/new` |
| `officer@demo.local` | คุณมานี มีของ | เจ้าหน้าที่พัสดุ (`OFFICER`) | `/officer/requisitions` |
| `courier1@demo.local` | คุณสมศักดิ์ ส่งไว | ผู้จัดส่งวัสดุ (`COURIER`) | `/courier/deliveries` |
| `courier2@demo.local` | คุณวันดี ถึงที่ | ผู้จัดส่งวัสดุ (`COURIER`) | `/courier/deliveries` |
| `head@demo.local` | ผศ.ดร.วิชัย นำทีม | หัวหน้าภาควิชา (`HEAD`) | `/head/dashboard` |

เคล็ดลับ: ใช้คนละ browser profile (หรือ incognito) เพื่อ login หลายบทบาทพร้อมกัน
เพราะ token เก็บใน `localStorage` ซึ่งใช้ร่วมกันทั้ง browser profile

## วิธีรันชุดทดสอบทั้งหมด

| ชุดทดสอบ | คำสั่ง | ผลล่าสุด |
|---|---|---|
| Server unit | `cd server && npm test` | 154/154 (26 ธ.ค. 2569) |
| Server e2e (HTTP จริง + SQLite `prisma/test.db`) | `cd server && npm run test:e2e` | 173/173 (22 ธ.ค. 2569) |
| Server coverage | `cd server && npm run test:cov` | — |
| Web component/unit (Vitest) | `cd web && npm test` | 242/242 (22 ธ.ค. 2569) |
| Web coverage | `cd web && npm run test:coverage` | — |
| System e2e (Playwright: web + server จริง) | `cd e2e && npm test` | มี 26 เทส (ยังไม่มีผลที่บันทึกไว้หลังเพิ่มงานจัดส่ง) |
| System e2e แบบเห็นเบราว์เซอร์ | `cd e2e && npm run test:headed` | (SLOWMO=400) |
| ดู HTML report ของ Playwright | `cd e2e && npm run report` | — |

อื่น ๆ: `npm run lint` และ `npm run typecheck` มีใน server และ web
รายละเอียดในแต่ละชุด อยู่ใน [04-testing.md](04-testing.md)

> หมายเหตุ: `npm test` ของ `e2e/` จะรัน `npm run db:reset` ก่อนเริ่มและหลังจบ (ดู `e2e/global-setup.ts`, `e2e/global-teardown.ts`)
> และจะเปิด server/web เองถ้ายังไม่มีตัวที่รันอยู่ (`reuseExistingServer: true`) — ถ้าเปิด server ค้างไว้แล้ว มันจะใช้ตัวเดิม
