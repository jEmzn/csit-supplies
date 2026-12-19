import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ParseIdPipe } from '../common/http/parse-id.pipe';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { DeliveriesService } from './deliveries.service';
import { MAX_DELIVERY_PHOTOS } from './delivery.rules';
import {
  DeliverInput,
  deliverSchema,
  ListDeliveriesQuery,
  listDeliveriesSchema,
} from './delivery.schemas';

// one extra file slot so "too many photos" is answered with a field error, not a multer 400
const DeliveryPhotosUpload = FilesInterceptor('photos', MAX_DELIVERY_PHOTOS + 1, {
  limits: { fileSize: 5 * 1024 * 1024, files: MAX_DELIVERY_PHOTOS + 1, fields: 8, fieldSize: 8192 },
});

/** UC-10 จัดการงานจัดส่งวัสดุ — courier only. */
@Controller('deliveries')
@Roles('COURIER')
export class DeliveriesController {
  constructor(private readonly deliveries: DeliveriesService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(listDeliveriesSchema)) query: ListDeliveriesQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.deliveries.list(user, query);
  }

  @Get(':id')
  detail(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.deliveries.get(user, id);
  }

  @Post(':id/accept')
  @HttpCode(200)
  accept(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.deliveries.accept(user, id);
  }

  @Post(':id/release')
  @HttpCode(200)
  release(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.deliveries.release(user, id);
  }

  @Post(':id/start')
  @HttpCode(200)
  start(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.deliveries.start(user, id);
  }

  @Post(':id/deliver')
  @HttpCode(200)
  @UseInterceptors(DeliveryPhotosUpload)
  deliver(
    @Param('id', ParseIdPipe) id: number,
    @Body(new ZodValidationPipe(deliverSchema)) body: DeliverInput,
    @CurrentUser() user: AuthUser,
    @UploadedFiles() photos?: { buffer: Buffer }[],
  ) {
    return this.deliveries.deliver(
      user,
      id,
      body,
      (photos ?? []).map((p) => p.buffer),
    );
  }
}

/** Delivery evidence photos, served with auth (requester / officer / courier of the job). */
@Controller('requisitions')
export class DeliveryPhotosController {
  constructor(private readonly deliveries: DeliveriesService) {}

  @Get(':id/delivery-photos/:photoId')
  @Header('Cache-Control', 'private, max-age=3600')
  async photo(
    @Param('id', ParseIdPipe) id: number,
    @Param('photoId', ParseIdPipe) photoId: number,
    @CurrentUser() user: AuthUser,
  ) {
    const { content, mimeType } = await this.deliveries.photo(user, id, photoId);
    return new StreamableFile(content, { type: mimeType, length: content.length });
  }
}
