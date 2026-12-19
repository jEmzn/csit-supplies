import { Module } from '@nestjs/common';
import { DeliveriesController, DeliveryPhotosController } from './deliveries.controller';
import { DeliveriesService } from './deliveries.service';

@Module({
  controllers: [DeliveriesController, DeliveryPhotosController],
  providers: [DeliveriesService],
})
export class DeliveriesModule {}
