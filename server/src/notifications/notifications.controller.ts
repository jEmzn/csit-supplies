import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ParseIdPipe } from '../common/http/parse-id.pipe';
import { queryBool } from '../common/validation/common-schemas';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { NotificationsService } from './notifications.service';

const listSchema = z.object({ unread: queryBool() });

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(listSchema)) query: z.output<typeof listSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.notifications.list(user.id, query.unread ?? false);
  }

  @Post(':id/read')
  @HttpCode(204)
  async read(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser): Promise<void> {
    await this.notifications.markRead(user.id, id);
  }
}
