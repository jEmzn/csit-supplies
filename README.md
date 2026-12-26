# CSIT Supplies Management System (Demo)

ระบบจัดการวัสดุ ภาควิชาวิทยาการคอมพิวเตอร์และเทคโนโลยีสารสนเทศ มหาวิทยาลัยนเรศวร

| โฟลเดอร์ | เนื้อหา |
|---|---|
| [`docs/`](docs/) | spec ของระบบ (`openapi.yaml` คือ API contract) และ diagram |
| [`server/`](server/) | Back-end: NestJS + Prisma + SQLite (port 3000, `/api/v1`) |
| [`web/`](web/) | Front-end: Next.js + Tailwind + TanStack Query (port 5173) · design: [`web/DESIGN.md`](web/DESIGN.md) |
| [`e2e/`](e2e/) | System tests: Playwright (web + server จริง) |
| [`documentation/`](documentation/) | เอกสารทำความเข้าใจระบบทุกส่วน และคู่มือผู้ใช้ |

## ตั้งค่าครั้งแรก

คัดลอกไฟล์ตั้งค่าก่อน (ไฟล์ `.env` ไม่อยู่ใน git)
```bash
cp server/.env.example server/.env
cp web/.env.example web/.env.local
```

## รัน Web และ API พร้อมกัน

หลังติดตั้ง dependencies ใน `web` และ `server` และเตรียมฐานข้อมูลตามขั้นตอนด้านล่างแล้ว ให้รันจากโฟลเดอร์หลักของโปรเจกต์

```bash
npm run dev
```

เปิดเว็บที่ http://localhost:5173 และ API ที่ http://localhost:3000/api/v1 คำสั่งนี้ใช้ฐานข้อมูลที่ตั้งค่าไว้ กด `Ctrl+C` เพื่อหยุดทั้งสองฝั่ง

## Quick start แบบแยก
```bash
cd server && npm install && npm run db:reset && npm run start:dev   # http://localhost:3000/api/v1
cd web    && npm install && npm run dev                             # http://localhost:5173
cd e2e    && npm install && npx playwright install chromium && npm run test:headed
```
บัญชีทดลอง (รหัสผ่าน `demo1234`)
- ผู้เบิก: `requester1@demo.local`, `requester2@demo.local`
- เจ้าหน้าที่พัสดุ: `officer@demo.local`
- ผู้จัดส่งวัสดุ: `courier1@demo.local`, `courier2@demo.local`
- หัวหน้าภาควิชา: `head@demo.local`

อ่านต่อ: [documentation/README.md](documentation/README.md)
