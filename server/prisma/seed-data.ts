/**
 * Seed data exactly as docs/04-data-model.md §4 (demo reference month: December 2026).
 * All wall-clock times below are Asia/Bangkok.
 *
 * `seedDatabase` wipes every table, resets SQLite autoincrement counters and inserts the
 * data with fixed ids, so it can be re-run at any time (db:reset and the e2e tests use it).
 */
import type { Prisma, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { bangkokDate } from '../src/common/time/bangkok';
import { NotificationMessages } from '../src/notifications/notification-messages';

export const DEMO_PASSWORD = 'demo1234';

export const SEED_USERS = [
  {
    id: 1,
    name: 'อ.สมชาย ใจดี',
    email: 'requester1@demo.local',
    role: 'REQUESTER',
    position: 'อาจารย์',
  },
  {
    id: 2,
    name: 'อ.สมหญิง รักเรียน',
    email: 'requester2@demo.local',
    role: 'REQUESTER',
    position: 'อาจารย์',
  },
  {
    id: 3,
    name: 'คุณมานี มีของ',
    email: 'officer@demo.local',
    role: 'OFFICER',
    position: 'เจ้าหน้าที่พัสดุ',
  },
  {
    id: 4,
    name: 'คุณสมศักดิ์ ส่งไว',
    email: 'courier1@demo.local',
    role: 'COURIER',
    position: 'ผู้จัดส่งวัสดุ',
  },
  {
    id: 5,
    name: 'คุณวันดี ถึงที่',
    email: 'courier2@demo.local',
    role: 'COURIER',
    position: 'ผู้จัดส่งวัสดุ',
  },
  {
    id: 6,
    name: 'ผศ.ดร.วิชัย นำทีม',
    email: 'head@demo.local',
    role: 'HEAD',
    position: 'หัวหน้าภาควิชา',
  },
] as const;

/** ราคาต่อหน่วย (สตางค์) ของวัสดุตัวอย่าง */
export const SEED_UNIT_PRICES: Record<string, number> = {
  'ST-001': 2500,
  'ST-002': 2500,
  'PP-001': 12000,
  'ST-004': 4500,
  'ST-005': 600,
  'ST-006': 8500,
  'PP-002': 24000,
  'PP-003': 3500,
  'PP-004': 300,
  'IT-001': 1800,
  'IT-002': 1800,
  'IT-003': 18900,
  'IT-004': 35000,
  'CL-001': 5500,
  'CL-002': 6500,
};

/** งบประมาณค่าวัสดุปีงบ 2570 (ตัวเลขตัวอย่าง ยังไม่ใช่งบจริง) รวม 30,000 บาท */
export const SEED_BUDGETS = [
  { fiscalYear: 2027, fundSource: 'STATE_BUDGET', amount: 20000 },
  { fiscalYear: 2027, fundSource: 'REVENUE', amount: 10000 },
] as const;

const CATEGORIES = [
  { id: 1, name: 'เครื่องเขียน' },
  { id: 2, name: 'กระดาษ' },
  { id: 3, name: 'อุปกรณ์คอมพิวเตอร์และไฟฟ้า' },
  { id: 4, name: 'วัสดุงานบ้านงานครัว' },
];

const ROOMS = [
  { id: 1, name: 'SC2-201' },
  { id: 2, name: 'SC2-202' },
  { id: 3, name: 'SC2-305' },
  { id: 4, name: 'SC2-306' },
  { id: 5, name: 'SC2-401 (ห้องปฏิบัติการคอมพิวเตอร์)' },
  { id: 6, name: 'ห้องประชุมภาควิชา' },
];

/** [id, code, name, categoryId, model, unit, openingQty] */
export const SEED_MATERIALS: [number, string, string, number, string | null, string, number][] = [
  [1, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน', 1, 'Pilot WBMK-M', 'ด้าม', 40],
  [2, 'ST-002', 'ปากกาไวท์บอร์ด สีแดง', 1, 'Pilot WBMK-M', 'ด้าม', 20],
  [3, 'PP-001', 'กระดาษ A4 80 แกรม', 2, 'Double A', 'รีม', 20],
  [4, 'ST-004', 'แปรงลบกระดานไวท์บอร์ด', 1, null, 'อัน', 10],
  [5, 'ST-005', 'ปากกาลูกลื่น สีน้ำเงิน', 1, '0.5 มม.', 'ด้าม', 100],
  [6, 'ST-006', 'แฟ้มสันกว้าง', 1, '3 นิ้ว', 'เล่ม', 15],
  [7, 'PP-002', 'กระดาษ A3 80 แกรม', 2, null, 'รีม', 5],
  [8, 'PP-003', 'กระดาษโน้ตกาว', 2, '3x3 นิ้ว', 'แพ็ก', 12],
  [9, 'PP-004', 'ซองน้ำตาล A4', 2, null, 'ซอง', 50],
  [10, 'IT-001', 'ถ่าน AA', 3, 'Alkaline', 'ก้อน', 24],
  [11, 'IT-002', 'ถ่าน AAA', 3, 'Alkaline', 'ก้อน', 24],
  [12, 'IT-003', 'แฟลชไดรฟ์', 3, '32 GB', 'อัน', 3],
  [13, 'IT-004', 'ปลั๊กพ่วง', 3, '4 ช่อง 3 เมตร', 'อัน', 4],
  [14, 'CL-001', 'กระดาษชำระม้วนใหญ่', 4, null, 'ม้วน', 30],
  [15, 'CL-002', 'น้ำยาทำความสะอาดอเนกประสงค์', 4, '1 ลิตร', 'ขวด', 6],
];

const OFFICER_ID = 3;
const HEAD_ID = 6;
const OPENING_RECORDED_AT = bangkokDate(2026, 9, 1, 8, 0);

/** [y, m, d, h, min] in Bangkok time */
type T = [number, number, number, number, number];
const at = (t: T) => bangkokDate(t[0], t[1], t[2], t[3], t[4]);

interface SeedRequisition {
  id: number;
  number: string;
  requesterId: number;
  type: 'ROOM_ACTIVITY' | 'OFFICIAL';
  roomId?: number;
  otherLocation?: string;
  officialTask?: string;
  requestedAt: T;
  status: 'PENDING' | 'PREPARED';
  fundSource?: 'STATE_BUDGET' | 'REVENUE';
  items: { materialId: number; requestedQty: number; issuedQty: number | null }[];
  acknowledgedAt?: T;
  preparedAt?: T;
}

const REQUISITIONS: SeedRequisition[] = [
  {
    id: 1,
    number: 'REQ-202610-0001',
    requesterId: 1,
    type: 'ROOM_ACTIVITY',
    roomId: 1,
    requestedAt: [2026, 10, 5, 9, 0],
    status: 'PREPARED',
    fundSource: 'STATE_BUDGET',
    items: [
      { materialId: 1, requestedQty: 4, issuedQty: 4 },
      { materialId: 3, requestedQty: 12, issuedQty: 12 },
    ],
    acknowledgedAt: [2026, 10, 6, 10, 0],
    preparedAt: [2026, 10, 6, 14, 0],
  },
  {
    id: 2,
    number: 'REQ-202610-0002',
    requesterId: 2,
    type: 'OFFICIAL',
    requestedAt: [2026, 10, 20, 14, 0],
    status: 'PREPARED',
    fundSource: 'REVENUE',
    items: [{ materialId: 4, requestedQty: 2, issuedQty: 2 }],
    acknowledgedAt: [2026, 10, 21, 9, 30],
    preparedAt: [2026, 10, 21, 11, 0],
  },
  {
    id: 3,
    number: 'REQ-202611-0001',
    requesterId: 1,
    type: 'OFFICIAL',
    requestedAt: [2026, 11, 3, 8, 45],
    status: 'PREPARED',
    fundSource: 'STATE_BUDGET',
    items: [{ materialId: 12, requestedQty: 2, issuedQty: 2 }],
    acknowledgedAt: [2026, 11, 4, 11, 0],
    preparedAt: [2026, 11, 4, 15, 0],
  },
  {
    id: 4,
    number: 'REQ-202611-0002',
    requesterId: 2,
    type: 'ROOM_ACTIVITY',
    roomId: 3,
    requestedAt: [2026, 11, 13, 10, 0],
    status: 'PREPARED',
    fundSource: 'REVENUE',
    items: [
      { materialId: 1, requestedQty: 6, issuedQty: 6 },
      { materialId: 3, requestedQty: 18, issuedQty: 18 },
    ],
    acknowledgedAt: [2026, 11, 14, 13, 0],
    preparedAt: [2026, 11, 14, 16, 0],
  },
  {
    id: 5,
    number: 'REQ-202611-0003',
    requesterId: 1,
    type: 'ROOM_ACTIVITY',
    otherLocation: 'ลานกิจกรรมหน้าคณะวิทยาศาสตร์ (งานวันวิทยาศาสตร์)',
    requestedAt: [2026, 11, 20, 9, 0],
    status: 'PREPARED',
    fundSource: 'REVENUE',
    items: [{ materialId: 14, requestedQty: 5, issuedQty: 5 }],
    acknowledgedAt: [2026, 11, 21, 10, 0],
    preparedAt: [2026, 11, 21, 13, 0],
  },
  {
    id: 6,
    number: 'REQ-202612-0001',
    requesterId: 2,
    type: 'ROOM_ACTIVITY',
    roomId: 3,
    requestedAt: [2026, 12, 2, 9, 15],
    status: 'PENDING',
    items: [{ materialId: 1, requestedQty: 2, issuedQty: null }],
  },
];

/** ของขวัญตัวอย่าง (มติ P2) */
export const SEED_REWARDS = [
  { id: 1, name: 'สมุดโน้ต A5', description: 'ปกแข็ง 80 แผ่น', pointCost: 100, stock: 20 },
  { id: 2, name: 'แก้วน้ำเก็บอุณหภูมิ', description: 'ขนาด 500 มล.', pointCost: 300, stock: 10 },
  { id: 3, name: 'ร่มพับ', description: 'พับ 3 ตอน', pointCost: 400, stock: 8 },
  { id: 4, name: 'กระเป๋าผ้า', description: 'ใส่เอกสารขนาด A4 ได้', pointCost: 200, stock: 15 },
];

const TABLES = [
  'Budget',
  'Notification',
  'PointTransaction',
  'RewardRedemption',
  'Reward',
  'SupplyReview',
  'CourierReview',
  'DeliveryPhoto',
  'PurchaseRequestItem',
  'PurchaseRequest',
  'RequisitionDocumentSignatures',
  'RequisitionApprover',
  'RequisitionItem',
  'Requisition',
  'StockReceipt',
  'OpeningStock',
  'Material',
  'Room',
  'Category',
  'User',
];

export async function seedDatabase(prisma: PrismaClient): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const userName = new Map<number, string>(SEED_USERS.map((u) => [u.id, u.name]));
  const material = new Map(SEED_MATERIALS.map((m) => [m[0], { name: m[2], unit: m[5] }]));

  await prisma.$transaction(async (tx) => {
    // wipe (children first) and reset AUTOINCREMENT counters so new rows continue from the seed ids
    for (const table of TABLES) await tx.$executeRawUnsafe(`DELETE FROM "${table}"`);
    await tx.$executeRawUnsafe(`DELETE FROM sqlite_sequence`);

    await tx.user.createMany({
      data: SEED_USERS.map((u) => ({
        ...u,
        passwordHash,
        createdAt: bangkokDate(2026, 9, 1, 8, 0),
      })),
    });
    await tx.category.createMany({ data: CATEGORIES });
    await tx.room.createMany({ data: ROOMS });

    await tx.material.createMany({
      data: SEED_MATERIALS.map(([id, code, name, categoryId, model, unit]) => ({
        id,
        code,
        name,
        categoryId,
        model,
        unit,
        unitPriceSatang: SEED_UNIT_PRICES[code] ?? null,
        imageUrl: `/static/materials/${code}.jpg`,
      })),
    });
    await tx.reward.createMany({ data: SEED_REWARDS });
    for (const b of SEED_BUDGETS) {
      await tx.budget.create({ data: { ...b, updatedById: HEAD_ID } });
    }
    await tx.openingStock.createMany({
      data: SEED_MATERIALS.map(([id, , , , , , qty]) => ({
        id,
        materialId: id,
        quantity: qty,
        recordedAt: OPENING_RECORDED_AT,
        recordedById: OFFICER_ID,
      })),
    });

    // PP-001 received 10 reams on 15 Sep 2026
    await tx.stockReceipt.create({
      data: {
        id: 1,
        materialId: 3,
        quantity: 10,
        receivedAt: bangkokDate(2026, 9, 15, 10, 0),
        note: 'รับเข้าตามรอบจัดซื้อเดือนกันยายน',
        recordedById: OFFICER_ID,
        createdAt: bangkokDate(2026, 9, 15, 10, 0),
      },
    });

    let itemId = 1;
    for (const r of REQUISITIONS) {
      const data: Prisma.RequisitionUncheckedCreateInput = {
        id: r.id,
        number: r.number,
        requesterId: r.requesterId,
        type: r.type,
        roomId: r.roomId ?? null,
        otherLocation: r.otherLocation ?? null,
        officialTask: r.officialTask ?? null,
        purpose: null,
        status: r.status,
        fundSource: r.fundSource ?? null,
        requestedAt: at(r.requestedAt),
        acknowledgedAt: r.acknowledgedAt ? at(r.acknowledgedAt) : null,
        acknowledgedById: r.acknowledgedAt ? OFFICER_ID : null,
        preparedAt: r.preparedAt ? at(r.preparedAt) : null,
        preparedById: r.preparedAt ? OFFICER_ID : null,
        items: { create: r.items.map((i) => ({ id: itemId++, ...i })) },
      };
      await tx.requisition.create({ data });
    }

    await tx.purchaseRequest.create({
      data: {
        id: 1,
        requesterId: 2,
        materialId: null,
        materialName: 'ปากกาไวท์บอร์ด สีดำ',
        spec: null,
        unit: 'ด้าม',
        quantity: 12,
        reason: 'ใช้สอนวิชาปฏิบัติการ',
        neededDate: '2026-11-30',
        status: 'DONE',
        createdAt: bangkokDate(2026, 11, 20, 9, 0),
        completedAt: bangkokDate(2026, 11, 25, 10, 0),
        completedById: OFFICER_ID,
      },
    });
    await tx.purchaseRequest.create({
      data: {
        id: 2,
        requesterId: 1,
        materialId: 3,
        materialName: 'กระดาษ A4 80 แกรม',
        spec: null,
        unit: 'รีม',
        quantity: 20,
        reason: 'กระดาษหมด ต้องใช้พิมพ์ข้อสอบ',
        neededDate: '2026-12-15',
        requisitionType: 'ROOM_ACTIVITY',
        roomId: 1,
        status: 'PENDING',
        createdAt: bangkokDate(2026, 12, 1, 10, 0),
      },
    });

    const req6 = REQUISITIONS[5];
    await tx.notification.createMany({
      data: [
        {
          id: 1,
          userId: OFFICER_ID,
          type: 'NEW_REQUISITION',
          refType: 'REQUISITION',
          refId: 6,
          isRead: false,
          createdAt: at(req6.requestedAt),
          message: NotificationMessages.newRequisition(
            req6.number,
            userName.get(req6.requesterId)!,
            req6.items.map((i) => ({
              materialName: material.get(i.materialId)!.name,
              quantity: i.requestedQty,
              unit: material.get(i.materialId)!.unit,
            })),
          ),
        },
        {
          id: 2,
          userId: OFFICER_ID,
          type: 'NEW_PURCHASE_REQUEST',
          refType: 'PURCHASE_REQUEST',
          refId: 2,
          isRead: false,
          createdAt: bangkokDate(2026, 12, 1, 10, 0),
          message: NotificationMessages.newPurchaseRequest(userName.get(1)!, {
            materialName: 'กระดาษ A4 80 แกรม',
            quantity: 20,
            unit: 'รีม',
          }),
        },
        {
          id: 3,
          userId: 2,
          type: 'PURCHASE_REQUEST_DONE',
          refType: 'PURCHASE_REQUEST',
          refId: 1,
          isRead: true,
          createdAt: bangkokDate(2026, 11, 25, 10, 0),
          message: NotificationMessages.purchaseRequestDone({
            materialName: 'ปากกาไวท์บอร์ด สีดำ',
            quantity: 12,
            unit: 'ด้าม',
          }),
        },
      ],
    });
  });
}
