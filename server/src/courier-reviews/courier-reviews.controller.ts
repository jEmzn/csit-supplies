import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ParseIdPipe } from '../common/http/parse-id.pipe';
import { type Pagination, paginationSchema } from '../common/validation/common-schemas';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import {
  SaveSupplyReviewInput,
  saveSupplyReviewSchema,
} from '../supply-reviews/supply-review.schemas';
import { CourierReviewsService } from './courier-reviews.service';

/** รีวิวผู้จัดส่ง: officers read everything; a courier reads their own without names (BR-C3). */
@Controller('courier-reviews')
export class CourierReviewsController {
  constructor(private readonly reviews: CourierReviewsService) {}

  @Get('summary')
  @Roles('OFFICER')
  summary() {
    return this.reviews.summary();
  }

  @Get('received')
  @Roles('COURIER')
  received(
    @Query(new ZodValidationPipe(paginationSchema)) q: Pagination,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reviews.listReceived(user.id, q.page, q.pageSize);
  }

  @Get('couriers/:courierId')
  @Roles('OFFICER')
  list(
    @Param('courierId', ParseIdPipe) courierId: number,
    @Query(new ZodValidationPipe(paginationSchema)) q: Pagination,
  ) {
    return this.reviews.listForCourier(courierId, q.page, q.pageSize);
  }
}

/** The review of one delivery. */
@Controller('requisitions')
export class RequisitionCourierReviewController {
  constructor(private readonly reviews: CourierReviewsService) {}

  @Get(':id/courier-review')
  @Roles('REQUESTER', 'OFFICER')
  get(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.reviews.get(user, id);
  }

  @Put(':id/courier-review')
  @Roles('REQUESTER')
  save(
    @Param('id', ParseIdPipe) id: number,
    @Body(new ZodValidationPipe(saveSupplyReviewSchema)) body: SaveSupplyReviewInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reviews.save(user.id, id, body);
  }
}
