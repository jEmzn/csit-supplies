import { JwtService } from '@nestjs/jwt';
import { ACCOUNTS, API, createTestContext, expectError, TestContext } from './helpers';

describe('Auth, guards, errors, CORS, static (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestContext();
  });
  afterAll(() => ctx.close());

  describe('POST /auth/login', () => {
    it.each([
      ['requester1', 'REQUESTER', 'อาจารย์'],
      ['requester2', 'REQUESTER', 'อาจารย์'],
      ['officer', 'OFFICER', 'เจ้าหน้าที่พัสดุ'],
      ['head', 'HEAD', 'หัวหน้าภาควิชา'],
    ] as const)('logs in %s', async (key, role, position) => {
      const { email, password, id, name } = ACCOUNTS[key];
      const res = await ctx.http().post(`${API}/auth/login`).send({ email, password }).expect(200);
      expect(res.body).toEqual({
        token: expect.any(String),
        user: { id, name, email, role, position },
      });
      expect(res.body.user).not.toHaveProperty('passwordHash');
      // JWT payload { sub, role }, 8 hours
      const payload = new JwtService().decode(res.body.token);
      expect(payload).toMatchObject({ sub: id, role });
      expect(payload.exp - payload.iat).toBe(8 * 3600);
    });

    it('wrong password / unknown email -> 401 INVALID_CREDENTIALS', async () => {
      const res = await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'requester1@demo.local', password: 'wrong' })
        .expect(401);
      expect(res.body).toEqual({
        error: { code: 'INVALID_CREDENTIALS', message: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' },
      });
      await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'nobody@demo.local', password: 'demo1234' })
        .expect(401);
    });

    it('missing fields -> 400 VALIDATION_ERROR with details', async () => {
      const res = await ctx.http().post(`${API}/auth/login`).send({}).expect(400);
      expectError(res.body, 'VALIDATION_ERROR');
      expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual([
        'email',
        'password',
      ]);
    });

    it('malformed JSON -> 400 VALIDATION_ERROR', async () => {
      const res = await ctx
        .http()
        .post(`${API}/auth/login`)
        .set('Content-Type', 'application/json')
        .send('{"email":')
        .expect(400);
      expectError(res.body, 'VALIDATION_ERROR');
    });
  });

  describe('GET /auth/me and 401', () => {
    it('returns the current user', async () => {
      const res = await ctx.as('officer').get('/auth/me').expect(200);
      expect(res.body).toEqual({
        id: 3,
        name: 'คุณมานี มีของ',
        email: 'officer@demo.local',
        role: 'OFFICER',
        position: 'เจ้าหน้าที่พัสดุ',
      });
    });

    it('no token -> 401 UNAUTHORIZED', async () => {
      const res = await ctx.http().get(`${API}/auth/me`).expect(401);
      expect(res.body).toEqual({ error: { code: 'UNAUTHORIZED', message: 'กรุณาเข้าสู่ระบบ' } });
    });

    it('invalid / foreign-signed / expired token -> 401 UNAUTHORIZED', async () => {
      for (const token of [
        'garbage',
        new JwtService({ secret: 'other' }).sign({ sub: 1, role: 'REQUESTER' }),
        new JwtService({ secret: process.env.JWT_SECRET }).sign(
          { sub: 1, role: 'REQUESTER' },
          { expiresIn: -10 },
        ),
        new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: 999, role: 'REQUESTER' }),
      ]) {
        const res = await ctx
          .http()
          .get(`${API}/materials`)
          .set('Authorization', `Bearer ${token}`)
          .expect(401);
        expectError(res.body, 'UNAUTHORIZED');
      }
    });

    it('every protected endpoint requires a token', async () => {
      for (const path of [
        '/categories',
        '/rooms',
        '/materials',
        '/requisitions/mine',
        '/notifications',
        '/reports/monthly?year=2026&month=11',
      ]) {
        await ctx.http().get(`${API}${path}`).expect(401);
      }
    });
  });

  describe('403 FORBIDDEN by role (BR-1)', () => {
    it.each([
      ['requester1', 'get', '/requisitions'],
      ['requester1', 'get', '/purchase-requests'],
      ['requester1', 'get', '/stock-receipts'],
      ['requester1', 'post', '/stock-receipts'],
      ['requester1', 'get', '/reports/monthly?year=2026&month=11'],
      ['requester1', 'post', '/requisitions/6/acknowledge'],
      ['requester1', 'post', '/requisitions/6/prepare'],
      ['requester1', 'patch', '/purchase-requests/2/status'],
      ['officer', 'post', '/requisitions'],
      ['officer', 'get', '/requisitions/mine'],
      ['officer', 'post', '/requisitions/6/cancel'],
      ['officer', 'post', '/purchase-requests'],
      ['officer', 'get', '/purchase-requests/mine'],
      ['officer', 'patch', '/auth/me'],
    ] as const)('%s %s %s -> 403', async (who, method, path) => {
      const res = await ctx
        .as(who)
        [method](path, method === 'get' ? undefined : {})
        .expect(403);
      expect(res.body).toEqual({ error: { code: 'FORBIDDEN', message: 'คุณไม่มีสิทธิ์ใช้งานส่วนนี้' } });
    });
  });

  describe('PATCH /auth/me', () => {
    it('saves only the signed-in requester profile and permits clearing the position', async () => {
      const requester = ctx.as('requester1');
      const original = (await requester.get('/auth/me').expect(200)).body;
      try {
        const saved = await requester.patch('/auth/me', { name: '  สมชาย ใจดี  ' }).expect(200);
        expect(saved.body).toEqual({ ...original, name: 'สมชาย ใจดี' });
        await requester.patch('/auth/me', { position: null }).expect(200);
        const current = await requester.get('/auth/me').expect(200);
        expect(current.body).toEqual({ ...saved.body, position: null });
        const other = await ctx.as('requester2').get('/auth/me').expect(200);
        expect(other.body.name).toBe(ACCOUNTS.requester2.name);
      } finally {
        await requester.patch('/auth/me', { name: original.name, position: original.position }).expect(200);
      }
    });

    it('rejects invalid names, empty updates, and identity changes', async () => {
      for (const body of [{ name: ' ' }, {}, { name: 'สมชาย', role: 'OFFICER' }, { id: 2, name: 'สมชาย' }]) {
        const res = await ctx.as('requester1').patch('/auth/me', body).expect(400);
        expectError(res.body, 'VALIDATION_ERROR');
      }
      await ctx.http().patch(`${API}/auth/me`).send({ name: 'สมชาย' }).expect(401);
    });
  });

  describe('404 NOT_FOUND', () => {
    it('unknown route', async () => {
      const res = await ctx.as('officer').get('/does-not-exist').expect(404);
      expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'ไม่พบข้อมูล' } });
      await ctx.http().get('/totally/unknown').expect(404);
    });

    it('non-numeric and unknown ids', async () => {
      expectError((await ctx.as('officer').get('/requisitions/abc').expect(404)).body, 'NOT_FOUND');
      expectError(
        (await ctx.as('officer').get('/requisitions/9999').expect(404)).body,
        'NOT_FOUND',
      );
      expectError(
        (await ctx.as('officer').get('/purchase-requests/9999').expect(404)).body,
        'NOT_FOUND',
      );
    });
  });

  describe('CORS', () => {
    it('allows the front-end origin', async () => {
      const res = await ctx
        .http()
        .get(`${API}/categories`)
        .set('Origin', 'http://localhost:5173')
        .set('Authorization', `Bearer ${ctx.tokens.officer}`)
        .expect(200);
      expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    });

    it('answers the preflight request', async () => {
      const res = await ctx
        .http()
        .options(`${API}/requisitions`)
        .set('Origin', 'http://localhost:5173')
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'authorization,content-type');
      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
      expect(res.headers['access-control-allow-methods']).toContain('POST');
    });

    it('does not allow other origins', async () => {
      const res = await ctx.http().get(`${API}/categories`).set('Origin', 'http://evil.example');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('static material images', () => {
    it('serves /static/materials/{code}.jpg outside the API prefix', async () => {
      const res = await ctx.http().get('/static/materials/ST-001.jpg').expect(200);
      expect(res.headers['content-type']).toBe('image/jpeg');
    });

    it('imageUrl in /materials points at a reachable absolute URL', async () => {
      const res = await ctx.as('requester1').get('/materials?q=ST-001').expect(200);
      const url = new URL(res.body.items[0].imageUrl);
      expect(url.pathname).toBe('/static/materials/ST-001.jpg');
      await ctx.http().get(url.pathname).expect(200);
    });
  });
});
