# System tests (Playwright)

End-to-end tests ที่ขับ **หน้าเว็บจริง** (`web/`, Next.js :5173) ต่อกับ **API จริง** (`server/`, NestJS :3000 + SQLite) ตาม Integration Checklist และสคริปต์ demo ใน `docs/05-work-split-and-integration.md`

## ติดตั้งครั้งแรก
```bash
cd e2e
npm install
npx playwright install chromium
```

## รัน
| คำสั่ง | ทำอะไร |
|---|---|
| `npm test` | รันแบบ headless (เร็ว ใช้ตรวจ/CI) |
| `npm run test:headed` | เปิดหน้าต่าง Chromium ให้เห็น ช้าลงจังหวะละ 400 ms (`SLOWMO`) เพื่อดูการทำงานทีละขั้น |
| `SLOWMO=800 npx playwright test --headed tests/02-requisition-flow.spec.ts` | ดูเฉพาะไฟล์เดียว ช้ากว่าเดิม |
| `npm run report` | เปิดรายงาน HTML (มีวิดีโอ + trace ของทุกเทส) |
| `npx playwright show-trace test-results/<test>/trace.zip` | ดู trace ทีละ action (DOM snapshot, network, console) |

- ถ้า server ทั้งสองยังไม่รัน Playwright จะสั่ง `npm run start:dev` (server) และ `npm run dev` (web) ให้เอง ถ้ารันอยู่แล้วจะใช้ตัวเดิม
- `global-setup.ts` รัน `npm run db:reset` ก่อนเริ่ม และ `global-teardown.ts` reset อีกครั้งหลังจบ เพื่อให้ฐานข้อมูลกลับเป็นข้อมูลตัวอย่างพร้อม demo (ตั้ง `KEEP_DB=1` ถ้าอยากเก็บสภาพหลังเทสไว้ดู)
- เทสทำงานต่อเนื่องกัน (workers = 1) เพราะใช้ฐานข้อมูลเดียวกันและแต่ละ flow ต่อยอดจากกัน

## เทสที่มี (26 เทส)

> ยังไม่มีเทสของ flow จัดส่งและบัญชีผู้จัดส่งในชุดนี้ ส่วนนั้นทดสอบที่ `server/test/deliveries.e2e-spec.ts` และ `web/src/features/deliveries/`

| ไฟล์ | ครอบคลุม |
|---|---|
| `tests/01-auth.spec.ts` | Login ผู้เบิก 2 บัญชีและเจ้าหน้าที่ + หน้าแรกตาม role, รหัสผ่านผิด, route guard, ลบ token แล้วกลับหน้า login, logout |
| `tests/02-requisition-flow.spec.ts` | F1 (ยอดคงเหลือ/ยอดที่เบิกได้, ป้ายหมด, เกินยอด, ต้องเลือกห้องในหน้าตรวจทาน แล้วส่ง), F4 (แจ้งเตือน → รับทราบ → ยอดคงเหลือลด → จัดเตรียมเสร็จสิ้น → ผู้เบิกได้แจ้งเตือน), เจ้าหน้าที่แก้สถานที่จัดกิจกรรม, F5 (ยกเลิก → ยอดที่เบิกได้คืน → เจ้าหน้าที่ได้แจ้งเตือน), แย่งกันเบิก IT-003 (หน้าตรวจทานแสดงว่าวัสดุหมด), รับทราบซ้ำ 2 แท็บ, เปิดใบของคนอื่นไม่ได้ |
| `tests/03-purchase-and-stock.spec.ts` | F2 แจ้งจัดซื้อเพิ่ม (วัสดุที่มี/ไม่มีในระบบ, BR-15, ยกเลิก BR-16), F6 รับเข้าวัสดุ → ดำเนินการเสร็จสิ้น → ระบบสร้างใบเบิกอัตโนมัติสถานะ "ยังไม่ได้จัดเตรียม" |
| `tests/04-monthly-report.spec.ts` | F3 รายงาน พ.ย. 2569 ตรงตาม docs/04 §4.4, ก.ย. 2569 "ไม่พบใบเบิกวัสดุที่จ่ายแล้ว…", ธ.ค. 2569 มีรายการที่เพิ่งทำ, เปลี่ยนเดือนโดยไม่ refresh |
| `tests/05-general.spec.ts` | ไม่มี enum ภาษาอังกฤษบนหน้าจอ, วันที่เป็น พ.ศ., จอ 360px ไม่มี scroll แนวนอน, ไม่มี error CORS/page error, ปุ่มส่งในหน้าตรวจทานยังมองเห็นเมื่อรายการยาว |

`tests/helpers.ts` รวม helper (login, หา material card, ใส่ตะกร้า, เลือกห้อง, กด confirm modal, เปิดแจ้งเตือน) โดยใช้ `data-testid` ที่ระบุไว้ใน `web/README.md`
