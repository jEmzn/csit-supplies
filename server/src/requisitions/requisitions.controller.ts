import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ParseIdPipe } from '../common/http/parse-id.pipe';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import {
  AcknowledgeInput,
  acknowledgeSchema,
  CreateRequisitionInput,
  createRequisitionSchema,
  ListRequisitionsQuery,
  listRequisitionsSchema,
  mineSchema,
} from './requisition.schemas';
import { RequisitionsService } from './requisitions.service';

@Controller('requisitions')
export class RequisitionsController {
  constructor(private readonly requisitions: RequisitionsService) {}

  @Post()
  @Roles('REQUESTER')
  create(
    @Body(new ZodValidationPipe(createRequisitionSchema)) body: CreateRequisitionInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.requisitions.create(user, body);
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

  @Get(':id')
  detail(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.requisitions.getForUser(user, id);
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
}
