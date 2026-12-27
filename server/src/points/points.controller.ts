import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import type { z } from 'zod';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ParseIdPipe } from '../common/http/parse-id.pipe';
import { type Pagination, paginationSchema } from '../common/validation/common-schemas';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import {
  CreateRewardInput,
  createRewardSchema,
  ListRedemptionsQuery,
  listRedemptionsSchema,
  redeemSchema,
  UpdateRewardInput,
  updateRewardSchema,
} from './points.schemas';
import { PointsService } from './points.service';
import { RewardsService } from './rewards.service';

/** แต้มสะสม: requesters see their own points only (BR-P8). */
@Controller('points')
@Roles('REQUESTER')
export class PointsController {
  constructor(private readonly points: PointsService) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.points.summary(user.id);
  }

  @Get('me/transactions')
  transactions(
    @Query(new ZodValidationPipe(paginationSchema)) q: Pagination,
    @CurrentUser() user: AuthUser,
  ) {
    return this.points.transactions(user.id, q.page, q.pageSize);
  }
}

@Controller('rewards')
export class RewardsController {
  constructor(private readonly rewards: RewardsService) {}

  @Get()
  @Roles('REQUESTER', 'OFFICER')
  list(@CurrentUser() user: AuthUser) {
    return this.rewards.list(user);
  }

  @Post()
  @Roles('OFFICER')
  create(@Body(new ZodValidationPipe(createRewardSchema)) body: CreateRewardInput) {
    return this.rewards.create(body);
  }

  @Put(':id')
  @Roles('OFFICER')
  update(
    @Param('id', ParseIdPipe) id: number,
    @Body(new ZodValidationPipe(updateRewardSchema)) body: UpdateRewardInput,
  ) {
    return this.rewards.update(id, body);
  }

  @Post(':id/redeem')
  @Roles('REQUESTER')
  redeem(
    @Param('id', ParseIdPipe) id: number,
    @Body(new ZodValidationPipe(redeemSchema)) body: z.output<typeof redeemSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.rewards.redeem(user, id, body.pointCost);
  }
}

@Controller('redemptions')
export class RedemptionsController {
  constructor(private readonly rewards: RewardsService) {}

  @Get('mine')
  @Roles('REQUESTER')
  mine(
    @Query(new ZodValidationPipe(paginationSchema)) q: Pagination,
    @CurrentUser() user: AuthUser,
  ) {
    return this.rewards.listMine(user.id, q.page, q.pageSize);
  }

  @Get()
  @Roles('OFFICER')
  list(@Query(new ZodValidationPipe(listRedemptionsSchema)) q: ListRedemptionsQuery) {
    return this.rewards.listAll(q);
  }

  @Post(':id/hand-over')
  @HttpCode(200)
  @Roles('OFFICER')
  handOver(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.rewards.handOver(user, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('REQUESTER', 'OFFICER')
  cancel(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.rewards.cancel(user, id);
  }
}
