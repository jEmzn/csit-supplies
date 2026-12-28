import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { CourierAvailabilityService } from './courier-availability.service';
import { CourierAvailabilityInput, courierAvailabilitySchema } from './delivery.schemas';

/** BR-D10: couriers say whether they take new jobs; requesters read how many do. */
@Controller('couriers')
export class CourierAvailabilityController {
  constructor(private readonly availability: CourierAvailabilityService) {}

  @Get('availability')
  @Roles('REQUESTER')
  summary() {
    return this.availability.summary();
  }

  @Get('me/availability')
  @Roles('COURIER')
  async mine(@CurrentUser() user: AuthUser) {
    return { available: await this.availability.isAvailable(user.id) };
  }

  @Post('me/heartbeat')
  @HttpCode(204)
  @Roles('COURIER')
  async heartbeat(@CurrentUser() user: AuthUser) {
    await this.availability.heartbeat(user.id);
  }

  @Put('me/availability')
  @Roles('COURIER')
  set(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(courierAvailabilitySchema)) body: CourierAvailabilityInput,
  ) {
    return this.availability.set(user.id, body.available);
  }
}
