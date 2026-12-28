import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { FundSource } from '@prisma/client';
import type { Request } from 'express';
import { z } from 'zod';
import { CurrentUser, Public, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { publicBaseUrl } from '../common/http/public-url';
import { ParseIdPipe } from '../common/http/parse-id.pipe';
import {
  optionalText,
  paginationShape,
  positiveInt,
  queryBool,
  queryInt,
  queryText,
} from '../common/validation/common-schemas';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { MaterialsService } from './materials.service';

const MaterialImageUpload = FileInterceptor('image', {
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 11, fieldSize: 8192 },
});
const parseMultipartInteger = (value: unknown) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
const MIN_REORDER_POINT = 5;
const reorderPointError = `จำนวนที่ใกล้หมดต้องเป็นจำนวนเต็มตั้งแต่ ${MIN_REORDER_POINT} ขึ้นไป`;

const materialQuerySchema = z.object({
  q: queryText(),
  categoryId: queryInt(),
  includeArchived: queryBool(),
  sort: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.enum(['name', 'frequency'], { error: 'ค่าที่ใช้ได้: name, frequency' }).default('name'),
  ),
  ...paginationShape,
});

const materialSchema = z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(180),
  categoryId: z.preprocess(parseMultipartInteger, positiveInt().optional()),
  categoryName: z.string().trim().min(1).max(120).optional(),
  unit: z.string().trim().min(1).max(50),
  model: optionalText(180),
  unitPrice: z.preprocess(
    (value) =>
      value === ''
        ? null
        : typeof value === 'string' && /^\d+(\.\d{1,2})?$/.test(value)
          ? Number(value)
          : value,
    z
      .number()
      .min(0)
      .max(21_474_836.47)
      .refine((value) => /^\d+(\.\d{1,2})?$/.test(String(value)), 'กรุณากรอกราคาทศนิยมไม่เกิน 2 ตำแหน่ง')
      .nullable()
      .optional(),
  ),
  imageUrl: z
    .url({ protocol: /^https?$/, error: 'กรุณากรอก URL รูปภาพที่ขึ้นต้นด้วย http:// หรือ https://' })
    .max(1000)
    .nullable()
    .optional(),
  openingQuantity: z.preprocess(
    parseMultipartInteger,
    z.number().int().min(0).max(2_147_483_647).optional(),
  ),
  receiveQuantity: z.preprocess(parseMultipartInteger, positiveInt().max(2_147_483_647).optional()),
  receiveFundSource: z.enum(FundSource).optional(),
  reorderPoint: z.preprocess(
    parseMultipartInteger,
    z
      .number({ error: reorderPointError })
      .int({ error: reorderPointError })
      .min(MIN_REORDER_POINT, { error: reorderPointError })
      .max(1_000_000, { error: 'จำนวนที่ใกล้หมดต้องไม่เกิน 1,000,000' })
      .optional(),
  ),
}).refine((value) => value.categoryId !== undefined || value.categoryName !== undefined, {
  path: ['categoryName'],
  error: 'กรุณาระบุหมวดหมู่วัสดุ',
}).refine((value) => value.receiveQuantity === undefined || value.receiveFundSource !== undefined, {
  path: ['receiveFundSource'],
  error: 'กรุณาเลือกแหล่งเงินของยอดรับเข้า',
}).refine((value) => value.receiveQuantity === undefined || value.openingQuantity === undefined, {
  path: ['receiveQuantity'],
  error: 'กรุณาระบุยอดรับเข้าเพียงครั้งเดียว',
});

const updateMaterialSchema = materialSchema.safeExtend({
  initialReceiptQuantity: z.preprocess(parseMultipartInteger, z.number().int().min(0).max(2_147_483_647).optional()),
  initialReceiptFundSource: z.enum(FundSource).optional(),
});

@Controller('materials')
export class MaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  /** GET /materials?q&categoryId&sort&page&pageSize — all roles. */
  @Get()
  list(
    @Query(new ZodValidationPipe(materialQuerySchema)) query: z.output<typeof materialQuerySchema>,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.materials.list(
      { ...query, includeArchived: user.role === 'OFFICER' && query.includeArchived },
      user.id,
      publicBaseUrl(req),
    );
  }

  @Post()
  @Roles('OFFICER')
  @UseInterceptors(MaterialImageUpload)
  create(
    @Body(new ZodValidationPipe(materialSchema)) input: z.output<typeof materialSchema>,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    @UploadedFile() image?: { buffer: Buffer },
  ) {
    return this.materials.create(input, user.id, publicBaseUrl(req), image?.buffer);
  }

  @Patch(':id')
  @Roles('OFFICER')
  @UseInterceptors(MaterialImageUpload)
  update(
    @Param('id', ParseIdPipe) id: number,
    @Body(new ZodValidationPipe(updateMaterialSchema)) input: z.output<typeof updateMaterialSchema>,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    @UploadedFile() image?: { buffer: Buffer },
  ) {
    return this.materials.update(id, input, user.id, publicBaseUrl(req), image?.buffer);
  }

  @Get(':id/initial-receipt')
  @Roles('OFFICER')
  initialReceipt(@Param('id', ParseIdPipe) id: number) {
    return this.materials.initialReceipt(id);
  }

  @Get(':id/image')
  @Public()
  @Header('Cache-Control', 'no-cache')
  async image(@Param('id', ParseIdPipe) id: number) {
    return new StreamableFile(await this.materials.image(id), { type: 'image/webp' });
  }

  @Delete(':id')
  @Roles('OFFICER')
  @HttpCode(204)
  remove(@Param('id', ParseIdPipe) id: number) {
    return this.materials.archive(id);
  }
}
