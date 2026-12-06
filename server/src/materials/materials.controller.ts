import { Controller, Get, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { CurrentUser } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { publicBaseUrl } from '../common/http/public-url';
import { paginationShape, queryInt, queryText } from '../common/validation/common-schemas';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { MaterialsService } from './materials.service';

const materialQuerySchema = z.object({
  q: queryText(),
  categoryId: queryInt(),
  sort: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.enum(['name', 'frequency'], { error: 'ค่าที่ใช้ได้: name, frequency' }).default('name'),
  ),
  ...paginationShape,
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
    return this.materials.list(query, user.id, publicBaseUrl(req));
  }
}
