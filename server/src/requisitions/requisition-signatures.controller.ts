import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { RequisitionDocumentsService } from './requisition-documents.service';
import { MAX_SIGNATURE_BYTES } from './requisition-signature';

const SignatureUpload = FileInterceptor('signature', {
  limits: { fileSize: MAX_SIGNATURE_BYTES, files: 1, fields: 1, fieldSize: 512 },
});
const approverSchema = z.object({ name: z.string().trim().min(1).max(120) });

@Controller('requisition-signatures')
@Roles('OFFICER')
export class RequisitionSignaturesController {
  constructor(private readonly documents: RequisitionDocumentsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  settings(@CurrentUser() user: AuthUser) {
    return this.documents.settings(user);
  }

  @Put('approver')
  @HttpCode(204)
  @UseInterceptors(SignatureUpload)
  saveApprover(
    @Body(new ZodValidationPipe(approverSchema)) body: z.output<typeof approverSchema>,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    return this.documents.saveApprover(body.name, file?.buffer);
  }

  @Put('officer')
  @HttpCode(204)
  @UseInterceptors(SignatureUpload)
  saveOfficer(@CurrentUser() user: AuthUser, @UploadedFile() file?: { buffer: Buffer }) {
    return this.documents.saveOfficer(user.id, file?.buffer);
  }
}
