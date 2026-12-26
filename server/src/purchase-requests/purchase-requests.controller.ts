import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ParseIdPipe } from '../common/http/parse-id.pipe';
import { paginationSchema, Pagination } from '../common/validation/common-schemas';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import {
  CreatePurchaseRequestInput,
  createPurchaseRequestSchema,
  ListPurchaseRequestsQuery,
  listPurchaseRequestsSchema,
  UpdatePurchaseRequestStatusInput,
  updatePurchaseRequestStatusSchema,
} from './purchase-request.schemas';
import { PurchaseRequestsService } from './purchase-requests.service';

@Controller('purchase-requests')
export class PurchaseRequestsController {
  constructor(private readonly purchaseRequests: PurchaseRequestsService) {}

  @Post()
  @Roles('REQUESTER')
  create(
    @Body(new ZodValidationPipe(createPurchaseRequestSchema)) body: CreatePurchaseRequestInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.purchaseRequests.create(user, body);
  }

  @Get('mine')
  @Roles('REQUESTER')
  mine(
    @Query(new ZodValidationPipe(paginationSchema)) q: Pagination,
    @CurrentUser() user: AuthUser,
  ) {
    return this.purchaseRequests.listMine(user.id, q.page, q.pageSize);
  }

  @Get()
  @Roles('OFFICER')
  list(@Query(new ZodValidationPipe(listPurchaseRequestsSchema)) query: ListPurchaseRequestsQuery) {
    return this.purchaseRequests.listAll(query);
  }

  @Get(':id')
  @Roles('REQUESTER', 'OFFICER')
  detail(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.purchaseRequests.getForUser(user, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('REQUESTER')
  cancel(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.purchaseRequests.cancel(user, id);
  }

  @Patch(':id/status')
  @Roles('OFFICER')
  updateStatus(
    @Param('id', ParseIdPipe) id: number,
    @Body(new ZodValidationPipe(updatePurchaseRequestStatusSchema))
    body: UpdatePurchaseRequestStatusInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.purchaseRequests.updateStatus(user, id, body.status);
  }
}
