import { createHash } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { RequisitionDocumentSignatures } from '@prisma/client';
import sharp from 'sharp';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/errors/app.exception';
import { ErrorCode } from '../common/errors/error-codes';
import { PrismaService } from '../prisma/prisma.service';
import { requisitionInclude, toRequisitionDto, type RequisitionDto } from './requisition.mapper';
import { renderRequisitionPdf, signatureDataUrl } from './requisition-pdf';
import { PREPARED_OR_LATER } from './requisition-status';

const APPROVER_ID = 1;

function documentRevision(requisition: RequisitionDto, signatures: RequisitionDocumentSignatures) {
  // delivery progress (status / courier / evidence) is not printed, so it must not change the revision
  const { status: _status, delivery: _delivery, ...printed } = requisition;
  return createHash('sha256')
    .update(
      JSON.stringify([
        printed,
        signatures.approverName,
        signatureDataUrl(signatures.approverSignatureImage),
        signatures.officerName,
        signatureDataUrl(signatures.officerSignatureImage),
      ]),
    )
    .digest('hex');
}

function requireRevision(expected: string | undefined, current: string) {
  if (expected && expected !== current) {
    throw new AppException(
      HttpStatus.PRECONDITION_FAILED,
      ErrorCode.INVALID_STATUS_TRANSITION,
      'ข้อมูลใบเบิกหรือลายเซ็นมีการเปลี่ยนแปลง กรุณาเปิดตัวอย่างใหม่ก่อนบันทึก',
    );
  }
}

async function normalizeSignature(buffer?: Buffer): Promise<Uint8Array<ArrayBuffer>> {
  const invalid = () => AppException.field('signature', 'กรุณาเลือกไฟล์ลายเซ็น PNG หรือ JPEG ที่เปิดได้');
  if (!buffer?.length) throw invalid();

  try {
    const image = sharp(buffer, { failOn: 'error', limitInputPixels: 16_000_000 });
    const { format, pages } = await image.metadata();
    if ((format !== 'png' && format !== 'jpeg') || (pages ?? 1) > 1) throw invalid();
    const png = await image
      .rotate()
      .resize(720, 300, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    return Uint8Array.from(png);
  } catch {
    throw invalid();
  }
}

@Injectable()
export class RequisitionDocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  async settings(user: AuthUser) {
    const [approver, officer] = await Promise.all([
      this.prisma.requisitionApprover.findUnique({ where: { id: APPROVER_ID } }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: user.id },
        select: { requisitionSignature: true },
      }),
    ]);
    return {
      approverName: approver?.name ?? null,
      approverSignature: approver ? signatureDataUrl(approver.signatureImage) : null,
      officerName: user.name,
      officerSignature: officer.requisitionSignature
        ? signatureDataUrl(officer.requisitionSignature)
        : null,
    };
  }

  async saveApprover(name: string, buffer?: Buffer) {
    const signatureImage = await normalizeSignature(buffer);
    await this.prisma.requisitionApprover.upsert({
      where: { id: APPROVER_ID },
      create: { id: APPROVER_ID, name, signatureImage },
      update: { name, signatureImage },
    });
  }

  async saveOfficer(userId: number, buffer?: Buffer) {
    const requisitionSignature = await normalizeSignature(buffer);
    await this.prisma.user.update({ where: { id: userId }, data: { requisitionSignature } });
  }

  async getPdf(id: number, options?: { revision?: string }) {
    const requisition = await this.prisma.requisition.findUnique({
      where: { id },
      include: { ...requisitionInclude, documentSignatures: true },
    });
    if (!requisition) throw AppException.notFound();
    // PREPARED and every later delivery stage keep the prepared document available
    if (!requisition.preparedAt || !PREPARED_OR_LATER.includes(requisition.status)) {
      throw AppException.invalidTransition('ส่งออก PDF ได้เมื่อจัดเตรียมใบเบิกเสร็จสิ้นแล้ว');
    }

    const data = toRequisitionDto(requisition);
    const signatures =
      requisition.documentSignatures ??
      (await this.currentSignatures(id, requisition.preparedById));
    const revision = documentRevision(data, signatures);
    requireRevision(options?.revision, revision);
    const pdf = await renderRequisitionPdf(data, requisition.preparedAt, signatures);

    if (options && !requisition.documentSignatures) {
      const saved = await this.saveDocumentSignatures(signatures);
      if (saved !== signatures) {
        const savedRevision = documentRevision(data, saved);
        requireRevision(options.revision, savedRevision);
        return {
          number: requisition.number,
          pdf: await renderRequisitionPdf(data, requisition.preparedAt, saved),
          revision: savedRevision,
        };
      }
    }
    return { number: requisition.number, pdf, revision };
  }

  private async currentSignatures(
    requisitionId: number,
    officerId: number | null,
  ): Promise<RequisitionDocumentSignatures> {
    const [approver, officer] = await this.prisma.$transaction([
      this.prisma.requisitionApprover.findUnique({ where: { id: APPROVER_ID } }),
      this.prisma.user.findFirst({
        where: { id: officerId ?? 0, role: 'OFFICER' },
        select: { name: true, requisitionSignature: true },
      }),
    ]);
    if (!approver || !officer?.requisitionSignature) {
      throw AppException.invalidTransition('กรุณาตั้งค่าลายเซ็นของผู้อนุมัติและเจ้าหน้าที่ผู้จัดเตรียมก่อนส่งออก PDF');
    }

    return {
      requisitionId,
      approverName: approver.name,
      approverSignatureImage: approver.signatureImage,
      officerName: officer.name,
      officerSignatureImage: officer.requisitionSignature,
    };
  }

  private async saveDocumentSignatures(signatures: RequisitionDocumentSignatures) {
    try {
      await this.prisma.requisitionDocumentSignatures.create({ data: signatures });
      return signatures;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'))
        throw error;
      return this.prisma.requisitionDocumentSignatures.findUniqueOrThrow({
        where: { requisitionId: signatures.requisitionId },
      });
    }
  }
}
