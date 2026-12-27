import { Module } from '@nestjs/common';
import { SupplyReviewsModule } from '../supply-reviews/supply-reviews.module';
import { CourierAvailabilityController } from './courier-availability.controller';
import { CourierAvailabilityService } from './courier-availability.service';
import { DeliveriesController, DeliveryPhotosController } from './deliveries.controller';
import { DeliveriesService } from './deliveries.service';

@Module({
  imports: [SupplyReviewsModule],
  controllers: [DeliveriesController, DeliveryPhotosController, CourierAvailabilityController],
  providers: [DeliveriesService, CourierAvailabilityService],
})
export class DeliveriesModule {}
