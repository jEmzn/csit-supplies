import sharp from 'sharp';
import { ACCOUNTS, API, createTestContext, TestContext } from './helpers';

describe('Requisition documents (e2e)', () => {
  let ctx: TestContext;
  let signature: Buffer;

  beforeAll(async () => {
    ctx = await createTestContext();
    signature = await sharp({
      create: { width: 96, height: 36, channels: 3, background: '#242667' },
    })
      .png()
      .toBuffer();
  });
  afterAll(async () => ctx?.close());

  function uploadApprover(name: string) {
    return ctx
      .http()
      .put(`${API}/requisition-signatures/approver`)
      .set('Authorization', `Bearer ${ctx.tokens.officer}`)
      .field('name', name)
      .attach('signature', signature, 'test-signature.png');
  }

  it('keeps signatures private, exports completed requisitions, and freezes the signatures for reprints', async () => {
    await ctx.as('requester1').get('/requisition-signatures').expect(403);
    await ctx.as('requester1').get('/requisitions/1/pdf').expect(403);
    await ctx.as('requester1').post('/requisitions/1/pdf').expect(403);
    await ctx.as('officer').post('/requisitions/6/pdf').expect(409);
    await ctx.as('officer').post('/requisitions/1/pdf').expect(409);
    await uploadApprover('หัวหน้าภาคทดสอบ').expect(204);

    const uploadOfficer = () =>
      ctx
        .http()
        .put(`${API}/requisition-signatures/officer`)
        .set('Authorization', `Bearer ${ctx.tokens.officer}`);
    await uploadOfficer().attach('signature', Buffer.from('invalid'), 'fake.png').expect(400);
    await uploadOfficer().attach('signature', signature, 'test-signature.png').expect(204);

    const settings = await ctx.as('officer').get('/requisition-signatures').expect(200);
    expect(settings.body).toMatchObject({
      approverName: 'หัวหน้าภาคทดสอบ',
      approverSignature: expect.stringMatching(/^data:image\/png;base64,/),
      officerName: ACCOUNTS.officer.name,
      officerSignature: expect.stringMatching(/^data:image\/png;base64,/),
    });
    const preview = await ctx
      .as('officer')
      .get('/requisitions/1/pdf')
      .set('Origin', 'http://localhost:5173')
      .expect(200)
      .expect('Content-Type', /application\/pdf/)
      .expect('Content-Disposition', 'inline; filename="REQ-202610-0001.pdf"')
      .expect('Access-Control-Expose-Headers', /X-Document-Revision/);
    const revision = String(preview.header['x-document-revision']);
    expect(revision).toMatch(/^[a-f0-9]{64}$/);
    expect(await ctx.prisma.requisitionDocumentSignatures.count()).toBe(0);

    const pdf = await ctx
      .as('officer')
      .post('/requisitions/1/pdf', { revision })
      .expect(200)
      .expect('Content-Type', /application\/pdf/)
      .expect('Content-Disposition', 'attachment; filename="REQ-202610-0001.pdf"');
    expect(Buffer.isBuffer(pdf.body)).toBe(true);
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');

    const otherPreview = await ctx.as('officer').get('/requisitions/2/pdf').expect(200);
    await uploadApprover('หัวหน้าภาคคนใหม่').expect(204);
    await ctx
      .as('officer')
      .post('/requisitions/2/pdf', { revision: otherPreview.header['x-document-revision'] })
      .expect(412);
    expect(
      await ctx.prisma.requisitionDocumentSignatures.findUnique({ where: { requisitionId: 2 } }),
    ).toBeNull();
    await ctx.as('officer').post('/requisitions/1/pdf').expect(200);
    expect(
      await ctx.prisma.requisitionDocumentSignatures.findUnique({ where: { requisitionId: 1 } }),
    ).toMatchObject({ approverName: 'หัวหน้าภาคทดสอบ', officerName: ACCOUNTS.officer.name });
    await ctx.as('officer').post('/requisitions/2/pdf').expect(200);
    expect(
      await ctx.prisma.requisitionDocumentSignatures.findUnique({ where: { requisitionId: 2 } }),
    ).toMatchObject({ approverName: 'หัวหน้าภาคคนใหม่' });

    const requesterImage = await sharp({
      create: { width: 96, height: 36, channels: 3, background: '#246735' },
    }).png().toBuffer();
    const signed = await ctx.as('requester1').createRequisition({
      type: 'OFFICIAL',
      items: [{ materialId: 1, requestedQty: 1 }],
    }, requesterImage).expect(201);
    const path = `/requisitions/${signed.body.id}`;
    await ctx.as('officer').post(`${path}/acknowledge`, { fundSource: 'STATE_BUDGET', items: [{ materialId: 1, issuedQty: 1 }] }).expect(200);
    await ctx.as('officer').post(`${path}/prepare`).expect(200);
    const signedPdf = await ctx.as('officer').get(`${path}/pdf`).expect(200);
    expect((signedPdf.body.toString('latin1').match(/\/Subtype \/Image/g) ?? []).length)
      .toBeGreaterThan((pdf.body.toString('latin1').match(/\/Subtype \/Image/g) ?? []).length);
  });
});
