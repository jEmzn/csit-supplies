import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import type { App } from 'supertest/types';
import { seedDatabase } from '../prisma/seed-data';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { bangkokYearMonth } from '../src/common/time/bangkok';
import { PrismaService } from '../src/prisma/prisma.service';

export const API = '/api/v1';

export const ACCOUNTS = {
  requester1: { email: 'requester1@demo.local', password: 'demo1234', id: 1, name: 'อ.สมชาย ใจดี' },
  requester2: {
    email: 'requester2@demo.local',
    password: 'demo1234',
    id: 2,
    name: 'อ.สมหญิง รักเรียน',
  },
  officer: { email: 'officer@demo.local', password: 'demo1234', id: 3, name: 'คุณมานี มีของ' },
  courier1: { email: 'courier1@demo.local', password: 'demo1234', id: 4, name: 'คุณสมศักดิ์ ส่งไว' },
  courier2: { email: 'courier2@demo.local', password: 'demo1234', id: 5, name: 'คุณวันดี ถึงที่' },
  head: { email: 'head@demo.local', password: 'demo1234', id: 6, name: 'ผศ.ดร.วิชัย นำทีม' },
} as const;
export type AccountKey = keyof typeof ACCOUNTS;

/** Expected balance / available after seeding (04-data-model §4.3), by material id. */
export const SEED_STOCK: Record<number, [code: string, balance: number, available: number]> = {
  1: ['ST-001', 30, 28],
  2: ['ST-002', 20, 20],
  3: ['PP-001', 0, 0],
  4: ['ST-004', 8, 8],
  5: ['ST-005', 100, 100],
  6: ['ST-006', 15, 15],
  7: ['PP-002', 5, 5],
  8: ['PP-003', 12, 12],
  9: ['PP-004', 50, 50],
  10: ['IT-001', 24, 24],
  11: ['IT-002', 24, 24],
  12: ['IT-003', 1, 1],
  13: ['IT-004', 4, 4],
  14: ['CL-001', 25, 25],
  15: ['CL-002', 6, 6],
};

/** ISO-8601 with +07:00 offset */
export const BANGKOK_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/;

/** "REQ-YYYYMM-" for the current Bangkok month (numbers of requisitions created during tests). */
export const currentPrefix = () => `REQ-${bangkokYearMonth(new Date())}-`;

export interface TestContext {
  app: INestApplication<App>;
  prisma: PrismaService;
  tokens: Record<AccountKey, string>;
  http: () => ReturnType<typeof request>;
  /** Authenticated request helpers */
  as: (who: AccountKey) => {
    get: (url: string) => request.Test;
    post: (url: string, body?: object) => request.Test;
    createRequisition: (body: object, signature?: Buffer | null) => request.Test;
    patch: (url: string, body?: object) => request.Test;
    put: (url: string, body?: object) => request.Test;
  };
  stockOf: (materialId: number) => Promise<{ balance: number; available: number }>;
  reseed: () => Promise<void>;
  close: () => Promise<void>;
}

/** Boot the real Nest app (same pipeline as main.ts) against prisma/test.db, seeded fresh. */
export async function createTestContext(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  configureApp(app);
  await app.init();
  const prisma = app.get(PrismaService);
  await seedDatabase(prisma);

  const server = app.getHttpServer() as App;
  const testSignature = await sharp({
    create: { width: 96, height: 36, channels: 3, background: '#242667' },
  }).png().toBuffer();
  const tokens = {} as Record<AccountKey, string>;
  for (const key of Object.keys(ACCOUNTS) as AccountKey[]) {
    const { email, password } = ACCOUNTS[key];
    const res = await request(server)
      .post(`${API}/auth/login`)
      .send({ email, password })
      .expect(200);
    tokens[key] = res.body.token;
  }

  const as = (who: AccountKey) => {
    const auth = { Authorization: `Bearer ${tokens[who]}` };
    return {
      get: (url: string) => request(server).get(`${API}${url}`).set(auth),
      post: (url: string, body?: object) => {
        const r = request(server).post(`${API}${url}`).set(auth);
        return body === undefined ? r : r.send(body);
      },
      createRequisition: (body: object, signature: Buffer | null = testSignature) => {
        const r = request(server).post(`${API}/requisitions`).set(auth)
          .field('requisition', JSON.stringify(body));
        return signature ? r.attach('signature', signature, 'test-signature.png') : r;
      },
      patch: (url: string, body?: object) => {
        const r = request(server).patch(`${API}${url}`).set(auth);
        return body === undefined ? r : r.send(body);
      },
      put: (url: string, body?: object) => {
        const r = request(server).put(`${API}${url}`).set(auth);
        return body === undefined ? r : r.send(body);
      },
    };
  };

  const stockOf = async (materialId: number) => {
    const res = await as('officer').get('/materials?pageSize=100').expect(200);
    const m = res.body.items.find((i: { id: number }) => i.id === materialId);
    return { balance: m.balance, available: m.available };
  };

  return {
    app,
    prisma,
    tokens,
    http: () => request(server),
    as,
    stockOf,
    reseed: () => seedDatabase(prisma),
    close: () => app.close(),
  };
}

/** Assert the contract error format. */
export function expectError(body: unknown, code: string): void {
  expect(body).toEqual({ error: expect.objectContaining({ code, message: expect.any(String) }) });
}
