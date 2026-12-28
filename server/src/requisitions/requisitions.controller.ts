import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { z } from 'zod';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/errors/app.exception';
import { ParseIdPipe } from '../common/http/parse-id.pipe';
import { parseOrThrow, ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { RequisitionDocumentsService } from './requisition-documents.service';
import { MAX_SIGNATURE_BYTES, normalizeSignature } from './requisition-signature';
import {
  AcknowledgeInput,
  acknowledgeSchema,
  createRequisitionSchema,
  ListRequisitionsQuery,
  listRequisitionsSchema,
  mineSchema,
  UpdateRequisitionLocationInput,
  updateRequisitionLocationSchema,
} from './requisition.schemas';
import { RequisitionsService } from './requisitions.service';

const exportSchema = z
  .object({
    revision: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .optional();

@Controller('requisitions')
export class RequisitionsController {
  constructor(
    private readonly requisitions: RequisitionsService,
    private readonly documents: RequisitionDocumentsService,
  ) {}

  @Post()
  @Roles('REQUESTER')
  @UseInterceptors(FileInterceptor('signature', {
    limits: { fileSize: MAX_SIGNATURE_BYTES, files: 1, fields: 1, fieldSize: 128 * 1024 },
  }))
  async create(
    @Body('requisition') requisition: unknown,
    @CurrentUser() user: AuthUser,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    if (!file?.buffer.length) {
      throw AppException.field('signature', 'กรุณาเซ็นหรือแนบรูปลายเซ็นก่อนส่งใบเบิกวัสดุ');
    }
    let payload: unknown;
    try {
      payload = typeof requisition === 'string' ? JSON.parse(requisition) : undefined;
    } catch {
      throw AppException.field('requisition', 'ข้อมูลใบเบิกวัสดุไม่ถูกต้อง');
    }
    const body = parseOrThrow(createRequisitionSchema, payload);
    return this.requisitions.create(user, body, await normalizeSignature(file.buffer));
  }

  @Get('mine')
  @Roles('REQUESTER')
  mine(
    @Query(new ZodValidationPipe(mineSchema)) q: { page: number; pageSize: number },
    @CurrentUser() user: AuthUser,
  ) {
    return this.requisitions.listMine(user.id, q.page, q.pageSize);
  }

  @Get()
  @Roles('OFFICER')
  list(@Query(new ZodValidationPipe(listRequisitionsSchema)) query: ListRequisitionsQuery) {
    return this.requisitions.listAll(query);
  }

  @Get('mine/pickup-offers')
  @Roles('REQUESTER')
  pickupOffers(@CurrentUser() user: AuthUser) {
    return this.requisitions.listPickupOffers(user.id);
  }

  @Post(':id/pickup-offer/dismiss')
  @HttpCode(204)
  @Roles('REQUESTER')
  async dismissPickupOffer(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    await this.requisitions.dismissPickupOffer(user.id, id);
  }

  @Post(':id/pickup')
  @HttpCode(200)
  @Roles('REQUESTER')
  switchToPickup(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.requisitions.switchToPickup(user.id, id);
  }

  @Get(':id')
  @Roles('REQUESTER', 'OFFICER')
  detail(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.requisitions.getForUser(user, id);
  }

  @Patch(':id/location')
  @Roles('OFFICER')
  updateLocation(
    @Param('id', ParseIdPipe) id: number,
    @Body(new ZodValidationPipe(updateRequisitionLocationSchema))
    body: UpdateRequisitionLocationInput,
  ) {
    return this.requisitions.updateLocation(id, body);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('REQUESTER')
  cancel(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.requisitions.cancel(user, id);
  }

  @Post(':id/acknowledge')
  @HttpCode(200)
  @Roles('OFFICER')
  acknowledge(
    @Param('id', ParseIdPipe) id: number,
    @Body(new ZodValidationPipe(acknowledgeSchema)) body: AcknowledgeInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.requisitions.acknowledge(user, id, body);
  }

  @Post(':id/prepare')
  @HttpCode(200)
  @Roles('OFFICER')
  prepare(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.requisitions.prepare(user, id);
  }

  @Get(':id/pdf')
  @Header('Cache-Control', 'no-store')
  @Roles('OFFICER')
  async previewPdf(
    @Param('id', ParseIdPipe) id: number,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { number, pdf, revision } = await this.documents.getPdf(id);
    res.setHeader('X-Document-Revision', revision);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `inline; filename="${number}.pdf"`,
      length: pdf.length,
    });
  }

  @Post(':id/pdf')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Roles('OFFICER')
  async exportPdf(
    @Param('id', ParseIdPipe) id: number,
    @Body(new ZodValidationPipe(exportSchema)) body?: z.output<typeof exportSchema>,
  ) {
    const { number, pdf } = await this.documents.getPdf(id, body ?? {});
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="${number}.pdf"`,
      length: pdf.length,
    });
  }
}
