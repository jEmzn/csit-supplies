import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ParseIdPipe } from '../common/http/parse-id.pipe';
import type { Pagination } from '../common/validation/common-schemas';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import {
  listSupplyReviewsSchema,
  SaveSupplyReviewInput,
  saveSupplyReviewSchema,
} from './supply-review.schemas';
import { SupplyReviewsService } from './supply-reviews.service';

/** รีวิววัสดุ: requesters write and see their own reviews only; officers read all of them (BR-R6). */
@Controller('supply-reviews')
export class SupplyReviewsController {
  constructor(private readonly reviews: SupplyReviewsService) {}

  @Get('mine')
  @Roles('REQUESTER')
  mine(@CurrentUser() user: AuthUser) {
    return this.reviews.listMine(user.id);
  }

  @Get('summary')
  @Roles('OFFICER')
  summary() {
    return this.reviews.summary();
  }

  @Get('requisitions/:requisitionId')
  @Roles('OFFICER')
  listForRequisition(@Param('requisitionId', ParseIdPipe) requisitionId: number) {
    return this.reviews.listForRequisition(requisitionId);
  }

  @Get('materials/:materialId')
  @Roles('OFFICER')
  list(
    @Param('materialId', ParseIdPipe) materialId: number,
    @Query(new ZodValidationPipe(listSupplyReviewsSchema)) q: Pagination,
  ) {
    return this.reviews.listForMaterial(materialId, q.page, q.pageSize);
  }

  @Put('materials/:materialId/mine')
  @Roles('REQUESTER')
  save(
    @Param('materialId', ParseIdPipe) materialId: number,
    @Body(new ZodValidationPipe(saveSupplyReviewSchema)) body: SaveSupplyReviewInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reviews.save(user.id, materialId, body);
  }
}
